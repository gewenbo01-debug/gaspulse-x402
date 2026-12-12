/**
 * Streamable HTTP & stdio MCP Server for GasPulse x402.
 */

import { PRICING, SERVICE_ID, SERVICE_NAME, SERVICE_VERSION } from "./config.js";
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
import { buildPaymentRequiredBody, extractPaymentHeader, verifyAndSettleX402 } from "./x402.js";

const TOOL_LIST = [
  {
    name: "get_base_gas_oracle",
    description:
      "Query live Base L2 & EVM EIP-1559 fee percentiles (p25/p50/p75/p90), next-block base fee, spike ratio, and USD costs for ETH/ERC-20/x402/Uniswap transactions (or pass sample=true).",
    annotations: {
      title: "Base L2 & EVM Gas Percentile Oracle",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        chain: {
          type: "string",
          enum: ["base", "arbitrum", "optimism", "polygon", "ethereum", "all"],
          description: "Target EVM chain or 'all' for 5-chain telemetry",
        },
        sample: { type: "boolean", description: "Return calibrated offline sample without RPC calls" },
      },
    },
  },
  {
    name: "estimate_multichain_tx_cost",
    description:
      "Compare exact USD transaction fee (L2 execution + L1 data fee) across Base, Arbitrum, Optimism, Polygon, and Ethereum with a maxUsdBudget circuit-breaker check.",
    annotations: {
      title: "5-Chain EVM Tx USD Cost Estimator",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        gasLimit: { type: "integer", minimum: 21000, maximum: 10000000, description: "Transaction gas limit (e.g. 65000 for ERC-20)" },
        calldataBytes: { type: "integer", minimum: 0, maximum: 131072, description: "Calldata payload length in bytes" },
        urgency: { type: "string", enum: ["economy", "standard", "fast", "urgent"], description: "Priority fee percentile tier" },
        maxUsdBudget: { type: "number", minimum: 0.0001, maximum: 1000, description: "Max USD cost budget per tx" },
        sample: { type: "boolean" },
      },
    },
  },
  {
    name: "get_erc20_balances",
    description:
      "Scan native ETH/POL, USDC, USDT, WETH, and optional custom ERC-20 token balances across Base, Arbitrum, Optimism, Polygon, and Ethereum with x402 settlement capacity.",
    annotations: {
      title: "5-Chain ERC-20 & Native Balance Scanner",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["address"],
      properties: {
        address: { type: "string", minLength: 42, maxLength: 42, description: "0x EVM wallet address" },
        chains: { type: "array", items: { type: "string" }, description: "Subset of base/arbitrum/optimism/polygon/ethereum" },
        customTokens: { type: "array", items: { type: "string" }, description: "Up to 5 custom ERC-20 contract addresses on primary chain" },
        includeZero: { type: "boolean", description: "Include zero-balance tokens" },
        sample: { type: "boolean" },
      },
    },
  },
  {
    name: "get_base_gas_oracle_paid",
    description:
      "Paid x402 endpoint ($0.001 Base USDC): live EIP-1559 fee percentiles (p25/p50/p75/p90), spike status & SHA-256 auditReceipt.",
    annotations: {
      title: "Paid Base L2 Gas Oracle (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        chain: { type: "string", enum: ["base", "arbitrum", "optimism", "polygon", "ethereum", "all"] },
      },
    },
  },
  {
    name: "estimate_multichain_tx_cost_paid",
    description:
      "Paid x402 endpoint ($0.002 Base USDC): 5-chain USD cost estimator, cheapest chain router & SHA-256 auditReceipt.",
    annotations: {
      title: "Paid 5-Chain Tx Cost Estimator (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        gasLimit: { type: "integer", minimum: 21000, maximum: 10000000 },
        calldataBytes: { type: "integer", minimum: 0, maximum: 131072 },
        urgency: { type: "string", enum: ["economy", "standard", "fast", "urgent"] },
        maxUsdBudget: { type: "number", minimum: 0.0001, maximum: 1000 },
      },
    },
  },
  {
    name: "get_erc20_balances_paid",
    description:
      "Paid x402 endpoint ($0.002 Base USDC): 5-chain native + USDC/USDT/WETH + custom ERC-20 balances & x402 capacity receipt.",
    annotations: {
      title: "Paid 5-Chain ERC-20 Balance Scanner (x402)",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      type: "object",
      additionalProperties: false,
      required: ["address"],
      properties: {
        address: { type: "string", minLength: 42, maxLength: 42 },
        chains: { type: "array", items: { type: "string" } },
        customTokens: { type: "array", items: { type: "string" } },
        includeZero: { type: "boolean" },
      },
    },
  },
];

export const MCP_TOOLS = TOOL_LIST;

function jsonRpcResult(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function jsonRpcError(id, code, message, data = undefined) {
  return { jsonrpc: "2.0", id, error: data ? { code, message, data } : { code, message } };
}

function textResult(obj, isError = false) {
  return {
    content: [{ type: "text", text: JSON.stringify(obj, null, 2) }],
    isError,
  };
}

export async function handleMcpRequest(rpc, { baseUrl = "https://gaspulse.psyverse.fun", headers = {} } = {}) {
  if (!rpc || rpc.jsonrpc !== "2.0" || typeof rpc.method !== "string") {
    return jsonRpcError(rpc?.id ?? null, -32600, "Invalid JSON-RPC 2.0 request");
  }

  const { id, method, params } = rpc;
  const isNotification = id === undefined || id === null;

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }

  if (method === "initialize") {
    return jsonRpcResult(id, {
      protocolVersion: "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: SERVICE_ID, title: SERVICE_NAME, version: SERVICE_VERSION },
    });
  }

  if (method === "ping") {
    return jsonRpcResult(id, {});
  }

  if (method === "tools/list") {
    return jsonRpcResult(id, { tools: TOOL_LIST });
  }

  if (method === "tools/call") {
    const toolName = params?.name;
    const args = params?.arguments || {};
    const meta = params?._meta || null;

    if (toolName === "get_base_gas_oracle") {
      if (args.sample) return jsonRpcResult(id, textResult(getSampleBaseGas()));
      const err = validateChainParam(args.chain);
      if (err) return jsonRpcResult(id, textResult({ error: err }, true));
      try {
        const out = await getBaseGasReport({
          chain: args.chain === "all" ? "base" : args.chain || "base",
          includeAllChains: args.chain === "all",
        });
        return jsonRpcResult(id, textResult(out));
      } catch (e) {
        return jsonRpcResult(id, textResult({ error: e.message }, true));
      }
    }

    if (toolName === "estimate_multichain_tx_cost") {
      if (args.sample) return jsonRpcResult(id, textResult(getSampleEstimate()));
      try {
        const out = await estimateMultiChainTx(args);
        return jsonRpcResult(id, textResult(out));
      } catch (e) {
        return jsonRpcResult(id, textResult({ error: e.message }, true));
      }
    }

    if (toolName === "get_erc20_balances") {
      if (args.sample) return jsonRpcResult(id, textResult(getSampleBalances()));
      const err = validateAddressParam(args.address);
      if (err) return jsonRpcResult(id, textResult({ error: err }, true));
      try {
        const out = await fetchErc20Balances(args);
        return jsonRpcResult(id, textResult(out));
      } catch (e) {
        return jsonRpcResult(id, textResult({ error: e.message }, true));
      }
    }

    const paidSpecs = {
      get_base_gas_oracle_paid: {
        amountAtomic: PRICING.baseGasAtomic,
        resourceUrl: `${baseUrl}/api/gas/base`,
        description: "Live Base L2 fee percentiles & USD action cost oracle ($0.001 Base USDC)",
        validate: () => validateChainParam(args.chain),
        run: () =>
          getBaseGasReport({
            chain: args.chain === "all" ? "base" : args.chain || "base",
            includeAllChains: args.chain === "all",
          }),
      },
      estimate_multichain_tx_cost_paid: {
        amountAtomic: PRICING.estimateAtomic,
        resourceUrl: `${baseUrl}/api/gas/estimate`,
        description: "5-chain EVM tx USD cost estimator & spike guard ($0.002 Base USDC)",
        validate: () => null,
        run: () => estimateMultiChainTx(args),
      },
      get_erc20_balances_paid: {
        amountAtomic: PRICING.balancesAtomic,
        resourceUrl: `${baseUrl}/api/erc20/balances`,
        description: "5-chain ERC-20 & native balance scanner ($0.002 Base USDC)",
        validate: () => validateAddressParam(args.address),
        run: () => fetchErc20Balances(args),
      },
    };

    const spec = paidSpecs[toolName];
    if (!spec) {
      return isNotification ? null : jsonRpcError(id, -32601, `Unknown tool: ${toolName}`);
    }

    const paymentPayload = extractPaymentHeader(headers, meta);
    if (!paymentPayload) {
      const body = buildPaymentRequiredBody({
        amountAtomic: spec.amountAtomic,
        resourceUrl: spec.resourceUrl,
        description: spec.description,
      });
      return jsonRpcResult(id, textResult(body, true));
    }

    const err = spec.validate();
    if (err) return jsonRpcResult(id, textResult({ error: err }, true));

    const settled = await verifyAndSettleX402({
      paymentPayload,
      amountAtomic: spec.amountAtomic,
      resourceUrl: spec.resourceUrl,
      description: spec.description,
    });
    if (!settled.ok) {
      return jsonRpcResult(id, textResult({ error: settled.reason, stage: settled.stage }, true));
    }

    const out = await spec.run();
    return jsonRpcResult(id, textResult({ ...out, x402_settlement: settled.settlement }));
  }

  return isNotification ? null : jsonRpcError(id, -32601, `Method not found: ${method}`);
}
