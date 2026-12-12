/**
 * Core configuration for GasPulse x402.
 */

export const SERVICE_ID = "gaspulse-x402";
export const SERVICE_NAME = "GasPulse x402";
export const SERVICE_VERSION = "1.0.0";
export const CANONICAL_URL = "https://gaspulse.psyverse.fun";
export const GITHUB_REPO_URL = "https://github.com/gewenbo01-debug/gaspulse-x402";
export const GLAMA_CONNECTOR_URL =
  "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/gaspulse-x402";
export const GLAMA_BADGE_URL =
  "https://glama.ai/mcp/connectors/io.github.gewenbo01-debug/gaspulse-x402/badges/score.svg";
export const HUB_URL = "https://sovereign-ai.psyverse.fun";

export const PAY_TO_ADDRESS = "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C";
export const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const FACILITATOR_URL = process.env.X402_FACILITATOR_URL || "https://facilitator.payai.network";
export const PAYMENT_PORTAL = "https://psyverse.fun/payment";
export const PAYPAL_URL = "https://paypal.me/gewenbo888/19";

export const LICENSE_SIGNING_SECRET =
  process.env.GASPULSE_LICENSE_SECRET || "gaspulse-x402-rpc-guard-kit-secret-2026";

export const PRICING = {
  baseGasAtomic: "1000", // $0.001 USDC on Base
  estimateAtomic: "2000", // $0.002 USDC on Base
  balancesAtomic: "2000", // $0.002 USDC on Base
  kitUsd: 19,
  kitAtomic: 19_000_000,
};

export const EVM_PAYMENT_CHAINS = {
  base: {
    name: "Base Mainnet",
    chainId: 8453,
    nativeSymbol: "ETH",
    isOpStack: true,
    blockTimeSec: 2,
    rpcUrl: "https://mainnet.base.org",
    rpcUrls: [
      "https://mainnet.base.org",
      "https://base-rpc.publicnode.com",
      "https://1rpc.io/base",
    ],
    tokens: {
      USDC: { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
      WETH: { address: "0x4200000000000000000000000000000000000006", decimals: 18 },
    },
    explorer: "https://basescan.org/tx/",
  },
  arbitrum: {
    name: "Arbitrum One",
    chainId: 42161,
    nativeSymbol: "ETH",
    isOpStack: false,
    blockTimeSec: 0.25,
    rpcUrl: "https://arb1.arbitrum.io/rpc",
    rpcUrls: [
      "https://arb1.arbitrum.io/rpc",
      "https://arbitrum-one-rpc.publicnode.com",
      "https://1rpc.io/arb",
    ],
    tokens: {
      USDC: { address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
      USDT: { address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6 },
      WETH: { address: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1", decimals: 18 },
    },
    explorer: "https://arbiscan.io/tx/",
  },
  optimism: {
    name: "Optimism",
    chainId: 10,
    nativeSymbol: "ETH",
    isOpStack: true,
    blockTimeSec: 2,
    rpcUrl: "https://mainnet.optimism.io",
    rpcUrls: [
      "https://mainnet.optimism.io",
      "https://optimism-rpc.publicnode.com",
      "https://1rpc.io/op",
    ],
    tokens: {
      USDC: { address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 },
      USDT: { address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
      WETH: { address: "0x4200000000000000000000000000000000000006", decimals: 18 },
    },
    explorer: "https://optimistic.etherscan.io/tx/",
  },
  polygon: {
    name: "Polygon PoS",
    chainId: 137,
    nativeSymbol: "POL",
    isOpStack: false,
    blockTimeSec: 2,
    rpcUrl: "https://polygon-bor-rpc.publicnode.com",
    rpcUrls: [
      "https://polygon-bor-rpc.publicnode.com",
      "https://1rpc.io/matic",
      "https://polygon-rpc.com",
    ],
    tokens: {
      USDC: { address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6 },
      USDT: { address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", decimals: 6 },
    },
    explorer: "https://polygonscan.com/tx/",
  },
  ethereum: {
    name: "Ethereum Mainnet",
    chainId: 1,
    nativeSymbol: "ETH",
    isOpStack: false,
    blockTimeSec: 12,
    rpcUrl: "https://ethereum-rpc.publicnode.com",
    rpcUrls: [
      "https://ethereum-rpc.publicnode.com",
      "https://1rpc.io/eth",
      "https://cloudflare-eth.com",
    ],
    tokens: {
      USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
      USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
      WETH: { address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", decimals: 18 },
    },
    explorer: "https://etherscan.io/tx/",
  },
};

export const GASPULSE_GUIDES = [
  {
    slug: "base-l2-fee-market-percentiles-explained",
    title: "Base L2 Fee Market: Next-Block Base Fee & p25/p50/p75 Priority Fees",
    description:
      "How Base EIP-1559 priority fee percentiles, L1 blob data fees, and 2-second blocks affect agent x402 and DeFi execution cost.",
    keyword: "base l2 gas oracle fee percentiles",
    faqQ: "Why do static eth_gasPrice calls overpay on Base L2?",
    faqA: "eth_gasPrice returns a single buffered quote, whereas querying eth_feeHistory percentiles (p25/p50/p75) reveals exact inclusion tiers and saves 35-65% during micro-bursts.",
  },
  {
    slug: "erc20-balance-checker-without-alchemy-api-key",
    title: "Check 5-Chain ERC-20 & USDC Balances Without Paid RPC Keys",
    description:
      "Query native ETH/POL, USDC, USDT, WETH, and custom ERC-20 balanceOf across Base, Arbitrum, Optimism, Polygon, and Ethereum with zero API keys.",
    keyword: "erc20 balance checker api no key",
    faqQ: "How can an AI agent verify USDC and gas runway across 5 EVM chains?",
    faqA: "GasPulse fans out eth_getBalance and ERC-20 balanceOf(0x70a08231) calls across redundant public RPCs and calculates both USD value and x402 settlement capacity.",
  },
  {
    slug: "base-vs-arbitrum-vs-ethereum-tx-cost-usd",
    title: "Base vs Arbitrum vs Optimism vs Ethereum Transaction Cost in USD",
    description:
      "Live EIP-1559 + L1 data fee comparison for ERC-20 transfers, Uniswap swaps, and contract deployments across 5 major EVM networks.",
    keyword: "base vs arbitrum gas cost usd",
    faqQ: "How much does an ERC-20 USDC transfer cost on Base vs Ethereum?",
    faqA: "A 65,000-gas ERC-20 transfer on Base typically costs under $0.002 including L1 data fees, compared to $0.40-$3.50 on Ethereum L1 depending on congestion.",
  },
  {
    slug: "protect-agent-wallets-from-gas-spike-drains",
    title: "Gas-Spike Circuit Breakers for Autonomous AI Trading & Payment Agents",
    description:
      "Prevent autonomous agents from draining ETH wallets during NFT mints or L1 blob spikes using p50/median spike ratios and hard maxUsdBudget guards.",
    keyword: "ai agent gas spike circuit breaker",
    faqQ: "What triggers a GasPulse ELEVATED or SPIKE circuit-breaker status?",
    faqA: "GasPulse compares the next-block base fee and p50 priority fee against the trailing 10-block median; ratios above 1.5x or 2.5x flag ELEVATED or SPIKE.",
  },
  {
    slug: "x402-base-gas-oracle-micropayments",
    title: "Pay-Per-Call Base Gas & Balance Oracle via x402 ($0.001/call)",
    description:
      "Replace $49-$199/mo Alchemy or QuickNode subscriptions with $0.001-$0.002 Base USDC x402 calls and Streamable HTTP / stdio MCP.",
    keyword: "x402 base gas oracle api",
    faqQ: "How much does each GasPulse x402 API call cost?",
    faqA: "$0.001 Base USDC for /api/gas/base, $0.002 for 5-chain /api/gas/estimate, and $0.002 for 5-chain /api/erc20/balances via PayAI Facilitator.",
  },
];
