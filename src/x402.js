/**
 * x402 Payment Required (v2 + v1) verification and settlement via PayAI Facilitator on Base Mainnet.
 */

import { BASE_USDC_ADDRESS, FACILITATOR_URL, PAYMENT_PORTAL, PAY_TO_ADDRESS } from "./config.js";
import { getSampleBaseGas } from "./gasEngine.js";

export function buildPaymentRequirements({ amountAtomic, resourceUrl, description }) {
  return {
    scheme: "exact",
    network: "eip155:8453",
    amount: String(amountAtomic),
    asset: BASE_USDC_ADDRESS,
    payTo: PAY_TO_ADDRESS,
    maxTimeoutSeconds: 120,
    extra: {
      name: "USD Coin",
      version: "2",
      resource: resourceUrl,
      description,
    },
  };
}

export function buildPaymentRequiredBody({
  amountAtomic,
  resourceUrl,
  description,
  bazaarMeta = null,
}) {
  const requirements = buildPaymentRequirements({ amountAtomic, resourceUrl, description });
  const priceUsd = (Number(amountAtomic) / 1e6).toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  const method = bazaarMeta?.method || "GET";
  const queryParams = bazaarMeta?.queryParams || {};
  const outputExample = bazaarMeta?.outputExample || getSampleBaseGas();

  return {
    x402Version: 2,
    error: "Payment Required",
    message: `This endpoint requires $${priceUsd} USDC on Base (eip155:8453) via x402.`,
    resource: {
      url: resourceUrl,
      description,
      mimeType: "application/json",
    },
    accepts: [requirements],
    extensions: {
      bazaar: {
        name: "GasPulse x402",
        discoverable: true,
        category: "data",
        tags: ["base-gas", "l2-fee-market", "erc20-balance", "eip1559", "evm-rpc", "x402"],
        info: {
          input: {
            type: "http",
            method,
            ...(method === "GET" ? { queryParams } : { bodyParams: bazaarMeta?.bodyParams || {} }),
            headers: {
              "PAYMENT-SIGNATURE": "x402 EIP-3009 USDC payment signature (Base mainnet)",
            },
          },
          output: {
            type: "json",
            example: outputExample,
          },
        },
        schema: {
          $schema: "https://json-schema.org/draft/2020-12/schema",
          type: "object",
          properties: {
            input: {
              type: "object",
              properties: {
                method: { type: "string", const: method },
                ...(method === "GET"
                  ? {
                      queryParams: {
                        type: "object",
                        properties: {
                          chain: { type: "string" },
                          address: { type: "string" },
                        },
                      },
                    }
                  : {
                      body: {
                        type: "object",
                        properties: {
                          chain: { type: "string" },
                          gasLimit: { type: "integer" },
                          address: { type: "string" },
                        },
                      },
                    }),
              },
              required: ["method"],
            },
            output: {
              type: "object",
              properties: {
                type: { type: "string", const: "json" },
                example: { type: "object" },
              },
              required: ["type"],
            },
          },
          required: ["input", "output"],
        },
      },
    },
    human_fallback: {
      payment_portal: PAYMENT_PORTAL,
      ens: "gewenbo.eth",
      wallet: PAY_TO_ADDRESS,
      note: "For the $19 GasPulse RPC Guard Kit ZIP, verify txHash on-chain or visit psyverse.fun/payment.",
    },
  };
}

export function encodeBase64Json(obj) {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64");
}

export function buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }) {
  const req = buildPaymentRequirements({ amountAtomic, resourceUrl, description });
  return encodeBase64Json({
    x402Version: 2,
    resource: { url: resourceUrl, description, mimeType: "application/json" },
    accepts: [req],
  });
}

export function extractPaymentHeader(headers, meta = null) {
  const rawV2 = headers["payment-signature"] || headers["PAYMENT-SIGNATURE"];
  const rawV1 = headers["x-payment"] || headers["X-PAYMENT"];
  const metaPay = meta?.["x402/payment"];
  const raw = rawV2 || rawV1 || (typeof metaPay === "string" ? metaPay : null);
  if (!raw || typeof raw !== "string") return null;

  const trimmed = raw.trim();
  return trimmed.startsWith("{")
    ? JSON.parse(trimmed)
    : JSON.parse(Buffer.from(trimmed, "base64").toString("utf8"));
}

function buildFacilitatorRequestBody(paymentPayload, requirements, resourceUrl) {
  const x402Version = Number(paymentPayload?.x402Version || 2);
  if (x402Version === 1) {
    return {
      x402Version: 1,
      paymentPayload,
      paymentRequirements: {
        scheme: "exact",
        network: "base",
        maxAmountRequired: String(requirements.amount),
        resource: resourceUrl,
        description: requirements.extra?.description || "GasPulse x402 endpoint",
        mimeType: "application/json",
        payTo: requirements.payTo,
        maxTimeoutSeconds: requirements.maxTimeoutSeconds || 120,
        asset: requirements.asset,
        extra: { name: "USD Coin", version: "2" },
      },
    };
  }
  return {
    x402Version: 2,
    paymentPayload,
    paymentRequirements: requirements,
  };
}

export async function verifyAndSettleX402({
  paymentPayload,
  amountAtomic,
  resourceUrl,
  description,
  preVerifyFn = null,
}) {
  if (typeof preVerifyFn === "function") {
    await preVerifyFn();
  }
  const requirements = buildPaymentRequirements({ amountAtomic, resourceUrl, description });
  const body = buildFacilitatorRequestBody(paymentPayload, requirements, resourceUrl);

  const verifyRes = await fetch(`${FACILITATOR_URL}/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const verifyJson = await verifyRes.json().catch(() => ({}));
  if (!verifyRes.ok || !verifyJson.isValid) {
    return {
      ok: false,
      stage: "verify",
      reason: verifyJson.invalidReason || verifyJson.error || `Facilitator verify HTTP ${verifyRes.status}`,
    };
  }

  const settleRes = await fetch(`${FACILITATOR_URL}/settle`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const settleJson = await settleRes.json().catch(() => ({}));
  if (!settleRes.ok || !settleJson.success) {
    return {
      ok: false,
      stage: "settle",
      reason: settleJson.errorReason || settleJson.error || `Facilitator settle HTTP ${settleRes.status}`,
    };
  }

  return {
    ok: true,
    payer: verifyJson.payer || settleJson.payer || "unknown",
    settlement: settleJson,
  };
}
