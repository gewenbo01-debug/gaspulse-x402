/**
 * Discovery descriptors for GasPulse x402: /.well-known/x402.json, /openapi.json, /llms.txt
 */

import {
  BASE_USDC_ADDRESS,
  CANONICAL_URL,
  GITHUB_REPO_URL,
  HUB_URL,
  PAYMENT_PORTAL,
  PAY_TO_ADDRESS,
  PRICING,
  SERVICE_NAME,
  SERVICE_VERSION,
} from "./config.js";
import { getSampleBaseGas, getSampleBalances, getSampleEstimate } from "./gasEngine.js";

function buildAccept(amountAtomic, description, resourceUrl) {
  return [
    {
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
    },
  ];
}

export function buildX402Catalog(baseUrl = CANONICAL_URL) {
  const endpoints = [
    {
      method: "GET",
      url: `${baseUrl}/api/gas/base`,
      pricing: "$0.001 USDC (Base)",
      description: "Live Base L2 & EVM EIP-1559 fee percentiles (p25/p50/p75/p90), L1+L2 action USD costs & spike status",
      accepts: buildAccept(
        PRICING.baseGasAtomic,
        "Live Base L2 fee percentiles & USD action cost oracle ($0.001 Base USDC)",
        `${baseUrl}/api/gas/base`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/gas/estimate`,
      pricing: "$0.002 USDC (Base)",
      description: "5-chain EVM transaction USD cost estimator, cheapest chain router & gas spike budget guard",
      accepts: buildAccept(
        PRICING.estimateAtomic,
        "5-chain EVM tx USD cost estimator & spike budget guard ($0.002 Base USDC)",
        `${baseUrl}/api/gas/estimate`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/erc20/balances`,
      pricing: "$0.002 USDC (Base)",
      description: "Zero-key 5-chain EVM native, USDC, USDT, WETH & custom ERC-20 balance scanner + x402 capacity check",
      accepts: buildAccept(
        PRICING.balancesAtomic,
        "5-chain ERC-20 & native balance scanner + x402 capacity ($0.002 Base USDC)",
        `${baseUrl}/api/erc20/balances`
      ),
    },
    {
      method: "GET",
      url: `${baseUrl}/api/sample/gas`,
      pricing: "FREE",
      description: "Deterministic Base L2 fee market & priority percentile sample",
    },
    {
      method: "GET",
      url: `${baseUrl}/api/sample/estimate`,
      pricing: "FREE",
      description: "Deterministic 5-chain tx USD cost comparison sample",
    },
    {
      method: "GET",
      url: `${baseUrl}/api/sample/balances`,
      pricing: "FREE",
      description: "Deterministic 5-chain ETH/USDC/USDT balance sample",
    },
  ];

  return {
    version: "x402/2",
    x402Version: 2,
    service: `${SERVICE_NAME} — Base L2 Fee Market, EVM Gas Percentile Oracle & 5-Chain ERC-20 Balance Scanner`,
    payTo: PAY_TO_ADDRESS,
    network: "eip155:8453",
    sampleUrl: `${baseUrl}/api/sample/gas`,
    resources: [
      `${baseUrl}/api/gas/base`,
      `${baseUrl}/api/gas/estimate`,
      `${baseUrl}/api/erc20/balances`,
    ],
    accepts: endpoints[0].accepts,
    provider: {
      name: SERVICE_NAME,
      description:
        "Zero-API-key Base L2 & EVM EIP-1559 fee percentiles (p25/p50/p75/p90), USD tx cost estimator, and 5-chain ERC-20 balance scanner via Base USDC (x402) or MCP.",
      ens: "gewenbo.eth",
      wallet: PAY_TO_ADDRESS,
      url: baseUrl,
      github: GITHUB_REPO_URL,
      paymentPortal: PAYMENT_PORTAL,
      bundleHub: HUB_URL,
    },
    mcp: {
      transport: "streamable-http",
      url: `${baseUrl}/mcp`,
      tools: [
        "get_base_gas_oracle",
        "estimate_multichain_tx_cost",
        "get_erc20_balances",
        "get_base_gas_oracle_paid",
        "estimate_multichain_tx_cost_paid",
        "get_erc20_balances_paid",
      ],
    },
    endpoints,
  };
}

export function buildOpenApiSpec(baseUrl = CANONICAL_URL) {
  return {
    openapi: "3.1.0",
    info: {
      title: `${SERVICE_NAME} API`,
      version: SERVICE_VERSION,
      description:
        "Zero-API-key Base L2 & EVM EIP-1559 fee percentile oracle, USD tx cost estimator, and 5-chain ERC-20 balance scanner via Base USDC x402 or MCP.",
      "x-guidance":
        "Use FREE /api/sample/gas, /api/sample/estimate, /api/sample/balances for previews. Use PAID /api/gas/base ($0.001), /api/gas/estimate ($0.002), or /api/erc20/balances ($0.002) via Base USDC x402.",
      contact: { name: "Gewenbo", url: PAYMENT_PORTAL },
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/health": {
        get: {
          operationId: "healthCheck",
          summary: "Service health & payment config",
          security: [],
          responses: { "200": { description: "Healthy service status" } },
        },
      },
      "/api/sample/gas": {
        get: {
          operationId: "sampleBaseGas",
          summary: "Free Base L2 fee percentile & USD cost sample",
          security: [],
          responses: {
            "200": { description: "Sample Base gas payload", content: { "application/json": { example: getSampleBaseGas() } } },
          },
        },
      },
      "/api/sample/estimate": {
        get: {
          operationId: "sampleTxEstimate",
          summary: "Free 5-chain EVM tx cost comparison sample",
          security: [],
          responses: {
            "200": { description: "Sample tx cost comparison", content: { "application/json": { example: getSampleEstimate() } } },
          },
        },
      },
      "/api/sample/balances": {
        get: {
          operationId: "sampleErc20Balances",
          summary: "Free 5-chain ERC-20 & native balance sample",
          security: [],
          responses: {
            "200": { description: "Sample 5-chain balance summary", content: { "application/json": { example: getSampleBalances() } } },
          },
        },
      },
      "/api/gas/base": {
        get: {
          operationId: "getBaseGasOracleX402",
          summary: "Live Base L2 & EVM EIP-1559 fee percentiles (p25/p50/p75/p90) & USD action costs ($0.001 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.001", currency: "USD" },
          },
          parameters: [
            { name: "chain", in: "query", schema: { type: "string", enum: ["base", "arbitrum", "optimism", "polygon", "ethereum", "all"], default: "base" } },
          ],
          responses: {
            "200": { description: "Live EIP-1559 fee percentiles & action USD costs" },
            "402": { description: "Payment Required (Base USDC x402)" },
          },
        },
      },
      "/api/gas/estimate": {
        get: {
          operationId: "estimateTxCostX402",
          summary: "5-chain EVM transaction USD cost estimator, cheapest chain router & budget guard ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.002", currency: "USD" },
          },
          parameters: [
            { name: "gasLimit", in: "query", schema: { type: "integer", default: 65000 } },
            { name: "calldataBytes", in: "query", schema: { type: "integer", default: 128 } },
            { name: "urgency", in: "query", schema: { type: "string", enum: ["economy", "standard", "fast", "urgent"], default: "standard" } },
            { name: "maxUsdBudget", in: "query", schema: { type: "number", default: 0.05 } },
          ],
          responses: {
            "200": { description: "5-chain tx USD breakdown & cheapest chain recommendation" },
            "402": { description: "Payment Required (Base USDC x402)" },
          },
        },
      },
      "/api/erc20/balances": {
        get: {
          operationId: "getErc20BalancesX402",
          summary: "5-chain EVM native ETH/POL, USDC, USDT, WETH & custom ERC-20 balance scanner ($0.002 Base USDC)",
          "x-payment-info": {
            protocols: [{ x402: { network: "eip155:8453", asset: "USDC" } }],
            price: { mode: "fixed", amount: "0.002", currency: "USD" },
          },
          parameters: [
            { name: "address", in: "query", required: true, schema: { type: "string", default: "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C" } },
            { name: "chains", in: "query", schema: { type: "string", default: "base,arbitrum,optimism,polygon,ethereum" } },
            { name: "includeZero", in: "query", schema: { type: "boolean", default: true } },
          ],
          responses: {
            "200": { description: "5-chain ERC-20 balances & x402 capacity check" },
            "402": { description: "Payment Required (Base USDC x402)" },
          },
        },
      },
    },
  };
}

export function buildLlmsTxt(baseUrl = CANONICAL_URL) {
  return `# ${SERVICE_NAME}
> Zero-API-key Base L2 & EVM EIP-1559 fee percentile oracle, USD transaction cost estimator, and 5-chain ERC-20 balance scanner for AI agents and developers.

## Endpoints
- Live Web Gas & Balance Explorer: ${baseUrl}/
- Shareable SSR Report: ${baseUrl}/report?chain=base
- Dynamic README Badge: ${baseUrl}/badge.svg?chain=base
- Free Samples:
  - GET ${baseUrl}/api/sample/gas
  - GET ${baseUrl}/api/sample/estimate
  - GET ${baseUrl}/api/sample/balances
- Paid x402 Endpoints (Base Mainnet USDC eip155:8453 -> ${PAY_TO_ADDRESS}):
  - GET ${baseUrl}/api/gas/base?chain=base ($0.001)
  - GET ${baseUrl}/api/gas/estimate?gasLimit=65000&urgency=standard ($0.002)
  - GET ${baseUrl}/api/erc20/balances?address=0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C ($0.002)
- Remote MCP (Streamable HTTP): ${baseUrl}/mcp
- Local stdio CLI: npx -y github:gewenbo01-debug/gaspulse-x402 --stdio
- Discovery: ${baseUrl}/.well-known/x402.json | ${baseUrl}/.well-known/mcp.json | ${baseUrl}/openapi.json

## Pro Kit ($19 One-Time)
- 8-file GasPulse RPC Guard Kit ZIP via 5-chain USDC/USDT (/api/verify-tx) or PayPal/WeChat/Alipay (${PAYMENT_PORTAL})
- Included in the $59 Sovereign AI Builder Bundle: ${HUB_URL}
`;
}
