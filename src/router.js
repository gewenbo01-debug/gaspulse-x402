/**
 * Shared HTTP router for Vercel Serverless (api/index.js) and local Node server (server.js).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CANONICAL_URL,
  GASPULSE_GUIDES,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_ID,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import {
  estimateMultiChainTx,
  fetchErc20Balances,
  getBaseGasReport,
  getSampleBalances,
  getSampleBaseGas,
  getSampleEstimate,
  validateAddressParam,
  validateChainParam,
} from "./gasEngine.js";
import { buildLlmsTxt, buildOpenApiSpec, buildX402Catalog } from "./discovery.js";
import { MCP_TOOLS, handleMcpRequest } from "./mcp.js";
import { renderBadgeSvg, renderGuidePage, renderHomePage, renderReportPage } from "./pages.js";
import {
  buildSampleZipBuffer,
  buildZipBuffer,
  getKitManifest,
  verifyKitToken,
  verifyOnChainStablecoinOrder,
} from "./txVerifier.js";
import {
  buildCompactPaymentHeader,
  buildPaymentRequiredBody,
  encodeBase64Json,
  extractPaymentHeader,
  verifyAndSettleX402,
} from "./x402.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "..", "public");

function corsHeaders(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, PAYMENT-SIGNATURE, X-PAYMENT, Authorization",
    "Access-Control-Expose-Headers": "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
    ...extra,
  };
}

function sendRaw(req, res, statusCode, body, headers = {}) {
  res.writeHead(statusCode, corsHeaders(headers));
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  res.end(body);
}

function sendJson(req, res, statusCode, data, extraHeaders = {}) {
  sendRaw(req, res, statusCode, JSON.stringify(data, null, 2), {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
}

function sendHtml(req, res, statusCode, html) {
  sendRaw(req, res, statusCode, html, {
    "Content-Type": "text/html; charset=utf-8",
  });
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function getBaseUrl(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  if (host.includes("gaspulse.psyverse.fun")) return CANONICAL_URL;
  if (!host) return CANONICAL_URL;
  const proto =
    req.headers["x-forwarded-proto"] ||
    (host.startsWith("127.0.0.1") || host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function handlePaidX402Route({
  req,
  res,
  baseUrl,
  amountAtomic,
  description,
  bazaarMeta,
  validateInput,
  runner,
}) {
  const resourceUrl = `${baseUrl}${new URL(req.url, baseUrl).pathname}`;
  const paymentPayload = extractPaymentHeader(req.headers);

  if (!paymentPayload) {
    const body = buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta });
    const encoded = encodeBase64Json(body);
    return sendJson(req, res, 402, body, {
      "PAYMENT-REQUIRED": encoded.length <= 8192 ? encoded : buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }),
    });
  }

  const inputError = validateInput ? validateInput() : null;
  if (inputError) {
    return sendJson(req, res, 400, { error: inputError });
  }

  let settled;
  try {
    settled = await verifyAndSettleX402({
      paymentPayload,
      amountAtomic,
      resourceUrl,
      description,
    });
  } catch (err) {
    return sendJson(req, res, 400, { error: err?.message || "Invalid request parameters" });
  }

  if (!settled.ok) {
    const body = {
      ...buildPaymentRequiredBody({ amountAtomic, resourceUrl, description, bazaarMeta }),
      verificationFailedReason: settled.reason,
    };
    const encoded = encodeBase64Json(body);
    return sendJson(req, res, 402, body, {
      "PAYMENT-REQUIRED": encoded.length <= 8192 ? encoded : buildCompactPaymentHeader({ amountAtomic, resourceUrl, description }),
    });
  }

  const result = await runner();
  const receiptHeader = encodeBase64Json({
    success: true,
    payer: settled.payer,
    settlement: settled.settlement,
  });
  return sendJson(
    req,
    res,
    200,
    { ...result, x402_settlement: settled.settlement },
    { "PAYMENT-RESPONSE": receiptHeader, "X-PAYMENT-RESPONSE": receiptHeader }
  );
}

export async function routeRequest(req, res) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, corsHeaders());
    res.end();
    return;
  }

  const baseUrl = getBaseUrl(req);
  const parsedUrl = new URL(req.url, baseUrl);
  const pathname = parsedUrl.pathname;

  try {
    if (pathname === "/" && (req.method === "GET" || req.method === "HEAD")) {
      return sendHtml(req, res, 200, renderHomePage(baseUrl));
    }

    if (pathname.startsWith("/guides/") && (req.method === "GET" || req.method === "HEAD")) {
      const slug = pathname.replace("/guides/", "").replace(/\/$/, "");
      const guide = GASPULSE_GUIDES.find((g) => g.slug === slug);
      if (!guide) return sendJson(req, res, 404, { error: "Guide not found" });
      return sendHtml(req, res, 200, renderGuidePage(guide, baseUrl));
    }

    if (pathname === "/report" && (req.method === "GET" || req.method === "HEAD")) {
      const mode = parsedUrl.searchParams.get("mode") || "gas";
      const sample =
        mode === "estimate"
          ? getSampleEstimate()
          : mode === "balances"
            ? getSampleBalances()
            : getSampleBaseGas();
      return sendHtml(req, res, 200, renderReportPage(sample, baseUrl));
    }

    if (pathname === "/badge.svg" && (req.method === "GET" || req.method === "HEAD")) {
      const sample = getSampleBaseGas();
      const metric = `${sample.primary.gasPriceGwei} gwei · ${sample.primary.spikeStatus}`;
      return sendRaw(req, res, 200, renderBadgeSvg({ label: "GasPulse Base", metric }), {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      });
    }

    if (pathname === "/icon.svg" && (req.method === "GET" || req.method === "HEAD")) {
      const buf = fs.readFileSync(path.join(PUBLIC_DIR, "icon.svg"));
      return sendRaw(req, res, 200, buf, { "Content-Type": "image/svg+xml; charset=utf-8" });
    }

    if (pathname === "/og.png" && (req.method === "GET" || req.method === "HEAD")) {
      const ogPath = path.join(PUBLIC_DIR, "og.png");
      if (fs.existsSync(ogPath)) {
        return sendRaw(req, res, 200, fs.readFileSync(ogPath), { "Content-Type": "image/png" });
      }
      return sendJson(req, res, 404, { error: "og.png not generated yet" });
    }

    if (pathname === "/robots.txt" && (req.method === "GET" || req.method === "HEAD")) {
      return sendRaw(req, res, 200, `User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`, {
        "Content-Type": "text/plain; charset=utf-8",
      });
    }

    if (pathname === "/sitemap.xml" && (req.method === "GET" || req.method === "HEAD")) {
      const urls = [
        `${baseUrl}/`,
        `${baseUrl}/report`,
        ...GASPULSE_GUIDES.map((g) => `${baseUrl}/guides/${g.slug}`),
      ];
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map((u) => `  <url><loc>${u}</loc></url>`)
        .join("\n")}\n</urlset>\n`;
      return sendRaw(req, res, 200, xml, { "Content-Type": "application/xml; charset=utf-8" });
    }

    if (pathname === "/llms.txt" && (req.method === "GET" || req.method === "HEAD")) {
      return sendRaw(req, res, 200, buildLlmsTxt(baseUrl), { "Content-Type": "text/plain; charset=utf-8" });
    }

    if (pathname === "/openapi.json" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, buildOpenApiSpec(baseUrl));
    }

    if (
      (pathname === "/.well-known/x402" ||
        pathname === "/.well-known/x402.json" ||
        pathname === "/api/x402/catalog") &&
      (req.method === "GET" || req.method === "HEAD")
    ) {
      return sendJson(req, res, 200, buildX402Catalog(baseUrl));
    }

    if (pathname === "/.well-known/mcp.json" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, {
        $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
        name: "io.github.gewenbo01-debug/gaspulse-x402",
        title: SERVICE_NAME,
        version: SERVICE_VERSION,
        description: "Zero-key Base L2 & EVM fee percentiles, USD tx estimator & 5-chain ERC-20 balance scanner.",
        url: baseUrl,
        remotes: [{ type: "streamable-http", url: `${baseUrl}/mcp` }],
      });
    }

    if (pathname === "/api/health" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, {
        status: "ok",
        service: SERVICE_ID,
        version: SERVICE_VERSION,
        payTo: PAY_TO_ADDRESS,
        ens: "gewenbo.eth",
        network: "eip155:8453",
        timestamp: new Date().toISOString(),
      });
    }

    if (pathname === "/api/sample/gas" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleBaseGas());
    }

    if (pathname === "/api/sample/estimate" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleEstimate());
    }

    if (pathname === "/api/sample/balances" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getSampleBalances());
    }

    if (pathname === "/api/kit-manifest" && (req.method === "GET" || req.method === "HEAD")) {
      return sendJson(req, res, 200, getKitManifest());
    }

    if (pathname === "/api/sample-kit" && (req.method === "GET" || req.method === "HEAD")) {
      const zip = buildSampleZipBuffer();
      return sendRaw(req, res, 200, zip, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="gaspulse-sample-kit.zip"',
        "Content-Length": String(zip.length),
      });
    }

    if (pathname === "/api/preview" && (req.method === "GET" || req.method === "POST")) {
      const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
      const mode = parsedUrl.searchParams.get("mode") || body.mode || "gas";
      if (mode === "estimate") {
        return sendJson(
          req,
          res,
          200,
          await estimateMultiChainTx({
            gasLimit: body.gasLimit || parsedUrl.searchParams.get("gasLimit") || 65000,
            calldataBytes: body.calldataBytes || parsedUrl.searchParams.get("calldataBytes") || 128,
            urgency: body.urgency || parsedUrl.searchParams.get("urgency") || "standard",
          })
        );
      }
      if (mode === "balances") {
        const address = body.address || parsedUrl.searchParams.get("address") || PAY_TO_ADDRESS;
        const err = validateAddressParam(address);
        if (err) return sendJson(req, res, 400, { error: err });
        return sendJson(req, res, 200, await fetchErc20Balances({ address }));
      }
      const chain = body.chain || parsedUrl.searchParams.get("chain") || "base";
      const err = validateChainParam(chain);
      if (err) return sendJson(req, res, 400, { error: err });
      return sendJson(
        req,
        res,
        200,
        await getBaseGasReport({
          chain: chain === "all" ? "base" : chain,
          includeAllChains: chain === "all",
        })
      );
    }

    if (pathname === "/api/verify-tx" && req.method === "POST") {
      const body = await readJsonBody(req);
      const result = await verifyOnChainStablecoinOrder({
        chain: body.chain || "base",
        txHash: body.txHash || "",
      });
      return sendJson(req, res, result.status, result);
    }

    if (pathname === "/api/download-kit" && (req.method === "GET" || req.method === "HEAD")) {
      const token = parsedUrl.searchParams.get("token") || "";
      const check = verifyKitToken(token);
      if (!check.valid) return sendJson(req, res, 401, { error: check.reason });
      const zip = buildZipBuffer();
      return sendRaw(req, res, 200, zip, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="gaspulse-rpc-guard-kit-v1.0.zip"',
        "Content-Length": String(zip.length),
      });
    }

    if (pathname === "/api/gas/base" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
      const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
      const chain = parsedUrl.searchParams.get("chain") || body.chain || "base";
      const sample = parsedUrl.searchParams.get("sample") === "1" || body.sample === true;
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.baseGasAtomic,
        description: "Live Base L2 & EVM EIP-1559 fee percentiles (p25/p50/p75/p90) & USD action costs ($0.001 Base USDC)",
        bazaarMeta: {
          method: "GET",
          queryParams: { chain: "base" },
          outputExample: getSampleBaseGas(),
        },
        validateInput: () => (sample ? null : validateChainParam(chain)),
        runner: () =>
          sample
            ? getSampleBaseGas()
            : getBaseGasReport({
                chain: chain === "all" ? "base" : chain,
                includeAllChains: chain === "all",
              }),
      });
    }

    if (pathname === "/api/gas/estimate" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
      const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
      const gasLimit = Number(parsedUrl.searchParams.get("gasLimit") || body.gasLimit || 65000);
      const calldataBytes = Number(parsedUrl.searchParams.get("calldataBytes") || body.calldataBytes || 128);
      const urgency = parsedUrl.searchParams.get("urgency") || body.urgency || "standard";
      const maxUsdBudget = Number(parsedUrl.searchParams.get("maxUsdBudget") || body.maxUsdBudget || 0.05);
      const sample = parsedUrl.searchParams.get("sample") === "1" || body.sample === true;
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.estimateAtomic,
        description: "5-chain EVM transaction USD cost estimator, cheapest chain router & gas spike budget guard ($0.002 Base USDC)",
        bazaarMeta: {
          method: "GET",
          queryParams: { gasLimit: "65000", calldataBytes: "128", urgency: "standard", maxUsdBudget: "0.05" },
          outputExample: getSampleEstimate(),
        },
        validateInput: () => null,
        runner: () =>
          sample
            ? getSampleEstimate()
            : estimateMultiChainTx({ gasLimit, calldataBytes, urgency, maxUsdBudget }),
      });
    }

    if (pathname === "/api/erc20/balances" && (req.method === "GET" || req.method === "POST" || req.method === "HEAD")) {
      const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
      const address = parsedUrl.searchParams.get("address") || body.address || "";
      const chains = parsedUrl.searchParams.get("chains") || body.chains || ["base", "arbitrum", "optimism", "polygon", "ethereum"];
      const customTokens = body.customTokens || [];
      const includeZero =
        parsedUrl.searchParams.get("includeZero") !== "false" && body.includeZero !== false;
      const sample = parsedUrl.searchParams.get("sample") === "1" || body.sample === true;
      return handlePaidX402Route({
        req,
        res,
        baseUrl,
        amountAtomic: PRICING.balancesAtomic,
        description: "Zero-key 5-chain EVM native, USDC, USDT, WETH & custom ERC-20 balance scanner + x402 capacity ($0.002 Base USDC)",
        bazaarMeta: {
          method: "GET",
          queryParams: { address: PAY_TO_ADDRESS, chains: "base,arbitrum,optimism,polygon,ethereum" },
          outputExample: getSampleBalances(),
        },
        validateInput: () => (sample ? null : validateAddressParam(address)),
        runner: () =>
          sample
            ? getSampleBalances()
            : fetchErc20Balances({ address, chains, customTokens, includeZero }),
      });
    }

    if (pathname === "/mcp") {
      if (req.method === "GET" || req.method === "HEAD") {
        return sendJson(req, res, 200, {
          name: SERVICE_ID,
          version: SERVICE_VERSION,
          transport: "streamable-http",
          tools: MCP_TOOLS.map((t) => ({ name: t.name, title: t.annotations?.title, annotations: t.annotations })),
        });
      }
      if (req.method === "POST") {
        const rpc = await readJsonBody(req).catch(() => null);
        const out = await handleMcpRequest(rpc, { baseUrl, headers: req.headers });
        if (out === null) {
          res.writeHead(204, corsHeaders());
          res.end();
          return;
        }
        return sendJson(req, res, 200, out);
      }
    }

    return sendJson(req, res, 404, { error: "Not found", path: pathname });
  } catch (err) {
    return sendJson(req, res, 500, { error: err?.message || "Internal Server Error" });
  }
}
