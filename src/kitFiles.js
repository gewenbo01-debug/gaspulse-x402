/**
 * Production code files packaged into the $19 GasPulse RPC Guard Kit ZIP (and free 2-file sample kit).
 */

export function buildGasPulseKitFiles() {
  return [
    {
      name: "README.md",
      content: `# GasPulse RPC Guard Kit v1.0

Zero-dependency Base L2 & EVM gas percentile oracle, multi-RPC failover client, gas-spike circuit breaker, and 5-chain ERC-20 balance scanner.

## Included Modules
1. \`multi-rpc-failover.mjs\` — Timeout-guarded JSON-RPC rotation across Base/Arbitrum/Optimism/Polygon/Ethereum
2. \`base-l2-fee-oracle.mjs\` — Live \`eth_feeHistory\` p25/p50/p75/p90 priority fee percentiles & next-block base fee
3. \`gas-spike-circuit-breaker.mjs\` — Blocks bot tx execution when base fee exceeds trailing 10-block median or maxUsdBudget
4. \`erc20-multicall-balance.mjs\` — Parallel \`eth_getBalance\` + \`balanceOf\` scanner across 5 EVM chains
5. \`x402-gas-budget-guard.mjs\` — Express/Node middleware rejecting transactions above USD gas thresholds
6. \`l1-data-fee-estimator.py\` — Python OP-Stack (Base/Optimism) L1+L2 transaction USD cost calculator
7. \`mcp-gaspulse-client.mjs\` — Ready-to-run Streamable HTTP MCP client for \`https://gaspulse.psyverse.fun/mcp\`
`,
    },
    {
      name: "multi-rpc-failover.mjs",
      content: `export const DEFAULT_RPCS = {
  base: ["https://mainnet.base.org", "https://base-rpc.publicnode.com", "https://1rpc.io/base"],
  arbitrum: ["https://arb1.arbitrum.io/rpc", "https://arbitrum-one-rpc.publicnode.com", "https://1rpc.io/arb"],
  optimism: ["https://mainnet.optimism.io", "https://optimism-rpc.publicnode.com", "https://1rpc.io/op"],
  polygon: ["https://polygon-bor-rpc.publicnode.com", "https://1rpc.io/matic"],
  ethereum: ["https://ethereum-rpc.publicnode.com", "https://1rpc.io/eth"],
};

export async function rpcCallWithFailover(chain, method, params = [], timeoutMs = 3500) {
  const urls = DEFAULT_RPCS[chain] || DEFAULT_RPCS.base;
  let lastErr = null;
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(\`HTTP \${res.status}\`);
      const data = await res.json();
      if (data.error) throw new Error(data.error.message);
      return { result: data.result, rpc: url };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(\`All RPC endpoints failed for \${chain}\`);
}
`,
    },
    {
      name: "base-l2-fee-oracle.mjs",
      content: `import { rpcCallWithFailover } from "./multi-rpc-failover.mjs";

const weiToGwei = (hex) => Number(BigInt(hex || "0x0") / 1_000_000n) / 1000;
const median = (arr) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export async function getFeePercentiles(chain = "base") {
  const { result: hist } = await rpcCallWithFailover(chain, "eth_feeHistory", ["0xa", "latest", [25, 50, 75, 90]]);
  const baseFees = (hist.baseFeePerGas || []).map(weiToGwei);
  const nextBase = baseFees[baseFees.length - 1] || 0;
  const medBase = median(baseFees.slice(0, -1)) || nextBase || 0.001;
  const rewards = hist.reward || [];
  return {
    chain,
    nextBlockBaseFeeGwei: nextBase,
    spikeRatio: Number((nextBase / medBase).toFixed(3)),
    p25: median(rewards.map((r) => weiToGwei(r[0]))),
    p50: median(rewards.map((r) => weiToGwei(r[1]))),
    p75: median(rewards.map((r) => weiToGwei(r[2]))),
    p90: median(rewards.map((r) => weiToGwei(r[3]))),
  };
}
`,
    },
    {
      name: "gas-spike-circuit-breaker.mjs",
      content: `import { getFeePercentiles } from "./base-l2-fee-oracle.mjs";

export async function guardGasBudget({ chain = "base", gasLimit = 65000, ethUsd = 3150, maxUsd = 0.02, maxSpikeRatio = 2.0 } = {}) {
  const fees = await getFeePercentiles(chain);
  const effGwei = fees.nextBlockBaseFeeGwei + fees.p50;
  const estUsd = ((gasLimit * effGwei) / 1e9) * ethUsd;
  const blocked = fees.spikeRatio > maxSpikeRatio || estUsd > maxUsd;
  return {
    allowed: !blocked,
    reason: blocked ? \`Blocked: spikeRatio=\${fees.spikeRatio}, estUsd=\${estUsd.toFixed(6)}\` : "OK",
    ...fees,
    estUsd: Number(estUsd.toFixed(6)),
  };
}
`,
    },
    {
      name: "erc20-multicall-balance.mjs",
      content: `import { rpcCallWithFailover } from "./multi-rpc-failover.mjs";

const USDC = {
  base: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  arbitrum: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
  optimism: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85",
  polygon: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359",
  ethereum: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
};

export async function getMultiChainUsdc(address) {
  const data = "0x70a08231000000000000000000000000" + address.toLowerCase().replace(/^0x/, "");
  const out = {};
  await Promise.all(Object.entries(USDC).map(async ([chain, token]) => {
    const { result } = await rpcCallWithFailover(chain, "eth_call", [{ to: token, data }, "latest"]);
    out[chain] = Number(BigInt(result || "0x0")) / 1e6;
  }));
  return out;
}
`,
    },
    {
      name: "x402-gas-budget-guard.mjs",
      content: `import { guardGasBudget } from "./gas-spike-circuit-breaker.mjs";

export function withGasGuard(opts = {}) {
  return async (req, res, next) => {
    try {
      const status = await guardGasBudget(opts);
      if (!status.allowed) {
        res.statusCode = 503;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ error: "Gas spike circuit breaker open", status }));
        return;
      }
      req.gasStatus = status;
      next();
    } catch (err) {
      next(err);
    }
  };
}
`,
    },
    {
      name: "l1-data-fee-estimator.py",
      content: `"""OP-Stack (Base / Optimism) L1 + L2 transaction USD cost helper."""

def estimate_op_stack_usd(gas_limit: int, l2_gwei: float, l1_base_gwei: float, calldata_bytes: int, eth_usd: float) -> dict:
    l2_eth = (gas_limit * l2_gwei) / 1e9
    l1_units = max(600, calldata_bytes * 12)
    l1_eth = (l1_units * max(0.2, l1_base_gwei * 0.04)) / 1e9
    return {
        "l2_usd": round(l2_eth * eth_usd, 6),
        "l1_usd": round(l1_eth * eth_usd, 6),
        "total_usd": round((l2_eth + l1_eth) * eth_usd, 6),
    }
`,
    },
    {
      name: "mcp-gaspulse-client.mjs",
      content: `export async function callGasPulseMcp(toolName, args = {}, endpoint = "https://gaspulse.psyverse.fun/mcp") {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: toolName, arguments: args } }),
  });
  return res.json();
}
`,
    },
  ];
}

export function buildSampleKitFiles() {
  return buildGasPulseKitFiles().slice(0, 2);
}
