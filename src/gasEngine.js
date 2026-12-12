/**
 * Zero-API-key Multi-Chain EVM Gas Percentile, USD Cost & ERC-20 Balance Engine.
 */

import crypto from "node:crypto";
import { EVM_PAYMENT_CHAINS } from "./config.js";

const CACHE = new Map();
const GAS_CACHE_TTL_MS = 35_000;
const SPOT_CACHE_TTL_MS = 60_000;
const BALANCE_CACHE_TTL_MS = 20_000;

export const DEFAULT_FALLBACK_SPOTS = { ETH: 3150, POL: 0.42 };

export const STANDARD_TX_GAS = {
  ethTransfer: 21000,
  erc20Transfer: 65000,
  x402Settle: 92000,
  uniswapV3Swap: 150000,
  contractDeploy: 450000,
};

export function isValidEvmAddress(addr) {
  return typeof addr === "string" && /^0x[0-9a-fA-F]{40}$/.test(addr.trim());
}

export function normalizeAddress(addr) {
  return String(addr || "").trim().toLowerCase();
}

export function normalizeChainKey(chain) {
  const key = String(chain || "base").trim().toLowerCase();
  if (key === "eth" || key === "mainnet") return "ethereum";
  if (key === "arb") return "arbitrum";
  if (key === "op") return "optimism";
  if (key === "matic") return "polygon";
  if (EVM_PAYMENT_CHAINS[key]) return key;
  return null;
}

export function sha256Receipt(payload) {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

function hexToBigInt(hex) {
  if (!hex || hex === "0x") return 0n;
  return BigInt(hex);
}

function weiToGweiNumber(weiBig) {
  const whole = Number(weiBig / 1_000_000n) / 1000;
  return Number(whole.toFixed(6));
}

function formatUnits(rawBig, decimals = 18) {
  const neg = rawBig < 0n;
  const v = neg ? -rawBig : rawBig;
  const s = v.toString().padStart(decimals + 1, "0");
  const head = s.slice(0, s.length - decimals) || "0";
  const tail = s.slice(s.length - decimals).replace(/0+$/, "");
  const str = tail ? `${head}.${tail.slice(0, 6)}` : head;
  return Number((neg ? "-" : "") + str);
}

function median(nums) {
  if (!nums.length) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function decodeAbiString(hex) {
  if (!hex || hex === "0x" || hex.length < 66) return "";
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (clean.length === 64) {
    // bytes32 string fallback (e.g. MKR-like contracts)
    return Buffer.from(clean, "hex").toString("utf8").replace(/\0/g, "").trim();
  }
  if (clean.length >= 192) {
    const len = parseInt(clean.slice(64, 128), 16);
    const dataHex = clean.slice(128, 128 + len * 2);
    return Buffer.from(dataHex, "hex").toString("utf8").replace(/\0/g, "").trim();
  }
  return "";
}

export async function rpcCall(chainKey, method, params = [], { fetchFn = fetch, timeoutMs = 3500 } = {}) {
  const cfg = EVM_PAYMENT_CHAINS[chainKey];
  if (!cfg) throw new Error(`Unsupported chain: ${chainKey}`);
  const rpcs = cfg.rpcUrls || [cfg.rpcUrl];
  let lastErr = null;
  for (const rpcUrl of rpcs) {
    try {
      const res = await fetchFn(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        lastErr = new Error(`RPC HTTP ${res.status} on ${rpcUrl}`);
        continue;
      }
      const json = await res.json();
      if (json.error) {
        lastErr = new Error(json.error.message || `RPC error on ${rpcUrl}`);
        continue;
      }
      return { result: json.result, rpcUsed: rpcUrl };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(`All RPCs failed for ${chainKey}`);
}

export async function fetchNativeSpotPrices({ fetchFn = fetch, useCache = true } = {}) {
  const cacheKey = "spot_prices";
  const now = Date.now();
  if (useCache && CACHE.has(cacheKey)) {
    const entry = CACHE.get(cacheKey);
    if (now - entry.ts < SPOT_CACHE_TTL_MS) return entry.data;
  }

  let ethUsd = null;
  let polUsd = null;
  let source = "coinbase_spot";

  try {
    const [ethRes, polRes] = await Promise.allSettled([
      fetchFn("https://api.coinbase.com/v2/prices/ETH-USD/spot", { signal: AbortSignal.timeout(3000) }),
      fetchFn("https://api.coinbase.com/v2/prices/POL-USD/spot", { signal: AbortSignal.timeout(3000) }),
    ]);
    if (ethRes.status === "fulfilled" && ethRes.value.ok) {
      const j = await ethRes.value.json();
      const v = Number(j?.data?.amount);
      if (Number.isFinite(v) && v > 0) ethUsd = v;
    }
    if (polRes.status === "fulfilled" && polRes.value.ok) {
      const j = await polRes.value.json();
      const v = Number(j?.data?.amount);
      if (Number.isFinite(v) && v > 0) polUsd = v;
    }
  } catch {
    // fall through to DefiLlama
  }

  if (!ethUsd || !polUsd) {
    try {
      const res = await fetchFn(
        "https://coins.llama.fi/prices/current/coingecko:ethereum,coingecko:matic-network",
        { signal: AbortSignal.timeout(3000) }
      );
      if (res.ok) {
        const j = await res.json();
        const e = Number(j?.coins?.["coingecko:ethereum"]?.price);
        const p = Number(j?.coins?.["coingecko:matic-network"]?.price);
        if (!ethUsd && Number.isFinite(e) && e > 0) {
          ethUsd = e;
          source = "defillama_spot";
        }
        if (!polUsd && Number.isFinite(p) && p > 0) polUsd = p;
      }
    } catch {
      // use fallback
    }
  }

  const out = {
    ETH: Number((ethUsd || DEFAULT_FALLBACK_SPOTS.ETH).toFixed(2)),
    POL: Number((polUsd || DEFAULT_FALLBACK_SPOTS.POL).toFixed(4)),
    source: ethUsd ? source : "fallback_calibrated",
  };
  if (useCache) CACHE.set(cacheKey, { ts: now, data: out });
  return out;
}

export function computeFeeStatsFromHistory(feeHistory, gasPriceHex, blockNumHex) {
  const baseFeesHex = Array.isArray(feeHistory?.baseFeePerGas) ? feeHistory.baseFeePerGas : [];
  const baseFeesGwei = baseFeesHex.map((h) => weiToGweiNumber(hexToBigInt(h)));
  const currentBaseFeeGwei =
    baseFeesGwei.length >= 2
      ? baseFeesGwei[baseFeesGwei.length - 2]
      : baseFeesGwei[0] ?? weiToGweiNumber(hexToBigInt(gasPriceHex));
  const nextBlockBaseFeeGwei =
    baseFeesGwei.length >= 1 ? baseFeesGwei[baseFeesGwei.length - 1] : currentBaseFeeGwei;

  const rewardMatrix = Array.isArray(feeHistory?.reward) ? feeHistory.reward : [];
  const p25Arr = [];
  const p50Arr = [];
  const p75Arr = [];
  const p90Arr = [];
  for (const row of rewardMatrix) {
    if (!Array.isArray(row)) continue;
    if (row[0] !== undefined) p25Arr.push(weiToGweiNumber(hexToBigInt(row[0])));
    if (row[1] !== undefined) p50Arr.push(weiToGweiNumber(hexToBigInt(row[1])));
    if (row[2] !== undefined) p75Arr.push(weiToGweiNumber(hexToBigInt(row[2])));
    if (row[3] !== undefined) p90Arr.push(weiToGweiNumber(hexToBigInt(row[3])));
  }

  const gasPriceGwei = weiToGweiNumber(hexToBigInt(gasPriceHex));
  const p25 = Number((median(p25Arr) || Math.max(0.0001, gasPriceGwei * 0.15)).toFixed(6));
  const p50 = Number((median(p50Arr) || Math.max(0.0005, gasPriceGwei * 0.25)).toFixed(6));
  const p75 = Number((median(p75Arr) || Math.max(0.001, gasPriceGwei * 0.45)).toFixed(6));
  const p90 = Number((median(p90Arr) || Math.max(0.002, gasPriceGwei * 0.85)).toFixed(6));

  const trailingBaseMedian = median(baseFeesGwei.slice(0, -1)) || nextBlockBaseFeeGwei || 0.001;
  const spikeRatio = trailingBaseMedian > 0 ? Number((nextBlockBaseFeeGwei / trailingBaseMedian).toFixed(3)) : 1;
  const spikeStatus = spikeRatio >= 2.5 ? "SPIKE" : spikeRatio >= 1.5 ? "ELEVATED" : "NORMAL";

  return {
    blockNumber: Number(hexToBigInt(blockNumHex)),
    gasPriceGwei,
    currentBaseFeeGwei,
    nextBlockBaseFeeGwei,
    trailingBaseMedianGwei: Number(trailingBaseMedian.toFixed(6)),
    spikeRatio,
    spikeStatus,
    priorityFeePercentilesGwei: { p25, p50, p75, p90 },
    recommendedMaxPriorityFeeGwei: p50,
    recommendedMaxFeePerGasGwei: Number((nextBlockBaseFeeGwei * 1.25 + p50).toFixed(6)),
  };
}

export function estimateTxCostUsd({
  chainKey,
  effectiveGasGwei,
  nativeSpotUsd,
  gasLimit = 65000,
  calldataBytes = 128,
  l1BaseFeeGwei = 5.0,
}) {
  const cfg = EVM_PAYMENT_CHAINS[chainKey];
  const l2ExecNative = (gasLimit * effectiveGasGwei) / 1e9;
  // Post-Ecotone OP-Stack L1 blob/calldata cost approximation (~16 gas/non-zero byte scaled by L1 blob/base fee factor)
  const l1DataGasUnits = cfg?.isOpStack ? Math.max(600, calldataBytes * 12) : 0;
  const l1FeeNative = cfg?.isOpStack ? (l1DataGasUnits * Math.max(0.2, l1BaseFeeGwei * 0.04)) / 1e9 : 0;
  const totalNative = l2ExecNative + l1FeeNative;
  const totalUsd = totalNative * nativeSpotUsd;
  return {
    gasLimit,
    l2ExecutionUsd: Number((l2ExecNative * nativeSpotUsd).toFixed(6)),
    l1DataFeeUsd: Number((l1FeeNative * nativeSpotUsd).toFixed(6)),
    totalUsd: Number(totalUsd.toFixed(6)),
    totalNative: Number(totalNative.toFixed(9)),
  };
}

export async function fetchChainGasTelemetry(
  chainKey,
  { fetchFn = fetch, useCache = true, l1BaseFeeGweiHint = null } = {}
) {
  const norm = normalizeChainKey(chainKey);
  if (!norm) throw new Error(`Unsupported chain: ${chainKey}`);
  const cfg = EVM_PAYMENT_CHAINS[norm];
  const cacheKey = `gas:${norm}`;
  const now = Date.now();
  if (useCache && CACHE.has(cacheKey)) {
    const entry = CACHE.get(cacheKey);
    if (now - entry.ts < GAS_CACHE_TTL_MS) return entry.data;
  }

  const [spots, feeHistRes, gasPriceRes, blockNumRes] = await Promise.all([
    fetchNativeSpotPrices({ fetchFn, useCache }),
    rpcCall(norm, "eth_feeHistory", ["0xa", "latest", [25, 50, 75, 90]], { fetchFn }),
    rpcCall(norm, "eth_gasPrice", [], { fetchFn }),
    rpcCall(norm, "eth_blockNumber", [], { fetchFn }),
  ]);

  const stats = computeFeeStatsFromHistory(feeHistRes.result, gasPriceRes.result, blockNumRes.result);
  const spotUsd = spots[cfg.nativeSymbol] || DEFAULT_FALLBACK_SPOTS.ETH;
  const l1BaseFeeGwei =
    l1BaseFeeGweiHint ?? (norm === "ethereum" ? stats.nextBlockBaseFeeGwei : 4.5);

  const tierEffective = {
    economy: stats.nextBlockBaseFeeGwei + stats.priorityFeePercentilesGwei.p25,
    standard: stats.nextBlockBaseFeeGwei + stats.priorityFeePercentilesGwei.p50,
    fast: stats.nextBlockBaseFeeGwei + stats.priorityFeePercentilesGwei.p75,
    urgent: stats.nextBlockBaseFeeGwei + stats.priorityFeePercentilesGwei.p90,
  };

  const actionCostsUsd = {
    ethTransfer: estimateTxCostUsd({
      chainKey: norm,
      effectiveGasGwei: tierEffective.standard,
      nativeSpotUsd: spotUsd,
      gasLimit: STANDARD_TX_GAS.ethTransfer,
      calldataBytes: 0,
      l1BaseFeeGwei,
    }),
    erc20Transfer: estimateTxCostUsd({
      chainKey: norm,
      effectiveGasGwei: tierEffective.standard,
      nativeSpotUsd: spotUsd,
      gasLimit: STANDARD_TX_GAS.erc20Transfer,
      calldataBytes: 68,
      l1BaseFeeGwei,
    }),
    x402Settle: estimateTxCostUsd({
      chainKey: norm,
      effectiveGasGwei: tierEffective.standard,
      nativeSpotUsd: spotUsd,
      gasLimit: STANDARD_TX_GAS.x402Settle,
      calldataBytes: 288,
      l1BaseFeeGwei,
    }),
    uniswapV3Swap: estimateTxCostUsd({
      chainKey: norm,
      effectiveGasGwei: tierEffective.standard,
      nativeSpotUsd: spotUsd,
      gasLimit: STANDARD_TX_GAS.uniswapV3Swap,
      calldataBytes: 256,
      l1BaseFeeGwei,
    }),
    contractDeploy: estimateTxCostUsd({
      chainKey: norm,
      effectiveGasGwei: tierEffective.standard,
      nativeSpotUsd: spotUsd,
      gasLimit: STANDARD_TX_GAS.contractDeploy,
      calldataBytes: 2400,
      l1BaseFeeGwei,
    }),
  };

  const payload = {
    chain: norm,
    chainName: cfg.name,
    chainId: cfg.chainId,
    nativeSymbol: cfg.nativeSymbol,
    nativeSpotUsd: spotUsd,
    spotSource: spots.source,
    blockTimeSec: cfg.blockTimeSec,
    rpcUsed: feeHistRes.rpcUsed,
    source: "live_rpc",
    ...stats,
    tierEffectiveGasGwei: {
      economy: Number(tierEffective.economy.toFixed(6)),
      standard: Number(tierEffective.standard.toFixed(6)),
      fast: Number(tierEffective.fast.toFixed(6)),
      urgent: Number(tierEffective.urgent.toFixed(6)),
    },
    actionCostsUsd,
  };

  if (useCache) CACHE.set(cacheKey, { ts: now, data: payload });
  return payload;
}

export async function getBaseGasReport({ chain = "base", includeAllChains = false, fetchFn = fetch, useCache = true } = {}) {
  const norm = normalizeChainKey(chain) || "base";
  const targetKeys = includeAllChains
    ? ["base", "arbitrum", "optimism", "polygon", "ethereum"]
    : [norm];

  // Fetch Ethereum L1 first if OP-stack chain is included so L1 fee calculation uses live L1 base fee
  let l1BaseFeeGweiHint = null;
  let ethTelemetry = null;
  if (includeAllChains || EVM_PAYMENT_CHAINS[norm]?.isOpStack) {
    try {
      ethTelemetry = await fetchChainGasTelemetry("ethereum", { fetchFn, useCache });
      l1BaseFeeGweiHint = ethTelemetry.nextBlockBaseFeeGwei;
    } catch {
      l1BaseFeeGweiHint = 4.5;
    }
  }

  const results = {};
  for (const k of targetKeys) {
    if (k === "ethereum" && ethTelemetry) {
      results[k] = ethTelemetry;
    } else {
      results[k] = await fetchChainGasTelemetry(k, { fetchFn, useCache, l1BaseFeeGweiHint });
    }
  }

  const primary = results[norm];
  const report = {
    ok: true,
    service: "GasPulse Base & L2 Fee Oracle",
    timestamp: new Date().toISOString(),
    primaryChain: norm,
    primary,
    ...(includeAllChains ? { chains: results } : {}),
  };
  return {
    ...report,
    auditReceipt: {
      algorithm: "sha256",
      digest: sha256Receipt(report),
      source: primary.source,
    },
  };
}

export async function estimateMultiChainTx({
  gasLimit = 65000,
  calldataBytes = 128,
  urgency = "standard",
  maxUsdBudget = 0.05,
  chains = ["base", "arbitrum", "optimism", "polygon", "ethereum"],
  fetchFn = fetch,
  useCache = true,
} = {}) {
  const safeGas = Math.min(10_000_000, Math.max(21000, Number(gasLimit) || 65000));
  const safeBytes = Math.min(131072, Math.max(0, Number(calldataBytes) || 128));
  const safeUrgency = ["economy", "standard", "fast", "urgent"].includes(urgency) ? urgency : "standard";
  const safeBudget = Number(maxUsdBudget) > 0 ? Number(maxUsdBudget) : 0.05;

  const validChains = (Array.isArray(chains) ? chains : String(chains).split(","))
    .map((c) => normalizeChainKey(c))
    .filter(Boolean);
  const targetChains = validChains.length ? [...new Set(validChains)] : ["base", "arbitrum", "optimism", "polygon", "ethereum"];

  let ethData = null;
  try {
    ethData = await fetchChainGasTelemetry("ethereum", { fetchFn, useCache });
  } catch {
    ethData = null;
  }
  const l1Hint = ethData?.nextBlockBaseFeeGwei ?? 4.5;

  const settled = await Promise.allSettled(
    targetChains.map((c) =>
      c === "ethereum" && ethData
        ? Promise.resolve(ethData)
        : fetchChainGasTelemetry(c, { fetchFn, useCache, l1BaseFeeGweiHint: l1Hint })
    )
  );

  const comparisons = [];
  for (let i = 0; i < targetChains.length; i++) {
    const res = settled[i];
    if (res.status !== "fulfilled") continue;
    const d = res.value;
    const effGwei = d.tierEffectiveGasGwei[safeUrgency] ?? d.tierEffectiveGasGwei.standard;
    const cost = estimateTxCostUsd({
      chainKey: d.chain,
      effectiveGasGwei: effGwei,
      nativeSpotUsd: d.nativeSpotUsd,
      gasLimit: safeGas,
      calldataBytes: safeBytes,
      l1BaseFeeGwei: l1Hint,
    });
    comparisons.push({
      chain: d.chain,
      chainName: d.chainName,
      chainId: d.chainId,
      blockNumber: d.blockNumber,
      spikeStatus: d.spikeStatus,
      effectiveGasGwei: effGwei,
      ...cost,
      withinBudget: cost.totalUsd <= safeBudget,
    });
  }

  comparisons.sort((a, b) => a.totalUsd - b.totalUsd);
  const cheapest = comparisons[0] || null;
  const ethComp = comparisons.find((c) => c.chain === "ethereum");
  const savingsVsEthereumPct =
    cheapest && ethComp && ethComp.totalUsd > 0
      ? Number((((ethComp.totalUsd - cheapest.totalUsd) / ethComp.totalUsd) * 100).toFixed(2))
      : null;

  const out = {
    ok: true,
    timestamp: new Date().toISOString(),
    params: {
      gasLimit: safeGas,
      calldataBytes: safeBytes,
      urgency: safeUrgency,
      maxUsdBudget: safeBudget,
    },
    cheapestChain: cheapest?.chain || null,
    cheapestUsd: cheapest?.totalUsd ?? null,
    savingsVsEthereumPct,
    comparisons,
  };
  return {
    ...out,
    auditReceipt: {
      algorithm: "sha256",
      digest: sha256Receipt(out),
    },
  };
}

function encodeBalanceOfCalldata(address) {
  return `0x70a08231000000000000000000000000${normalizeAddress(address).slice(2)}`;
}

export async function fetchErc20Balances({
  address,
  chains = ["base", "arbitrum", "optimism", "polygon", "ethereum"],
  customTokens = [],
  includeZero = true,
  fetchFn = fetch,
  useCache = true,
} = {}) {
  if (!isValidEvmAddress(address)) {
    throw new Error("Invalid EVM address (expected 0x followed by 40 hex chars)");
  }
  const normAddr = normalizeAddress(address);
  const validChains = (Array.isArray(chains) ? chains : String(chains).split(","))
    .map((c) => normalizeChainKey(c))
    .filter(Boolean);
  const targetChains = validChains.length ? [...new Set(validChains)] : ["base", "arbitrum", "optimism", "polygon", "ethereum"];
  const validCustom = (Array.isArray(customTokens) ? customTokens : [])
    .map((t) => String(t).trim())
    .filter((t) => isValidEvmAddress(t))
    .slice(0, 5);

  const cacheKey = `bal:${normAddr}:${targetChains.join(",")}:${validCustom.join(",")}:${includeZero}`;
  const now = Date.now();
  if (useCache && CACHE.has(cacheKey)) {
    const entry = CACHE.get(cacheKey);
    if (now - entry.ts < BALANCE_CACHE_TTL_MS) return entry.data;
  }

  const spots = await fetchNativeSpotPrices({ fetchFn, useCache });
  const callData = encodeBalanceOfCalldata(normAddr);

  const perChain = await Promise.all(
    targetChains.map(async (chainKey) => {
      const cfg = EVM_PAYMENT_CHAINS[chainKey];
      const nativeBalPromise = rpcCall(chainKey, "eth_getBalance", [normAddr, "latest"], { fetchFn });

      const tokenEntries = Object.entries(cfg.tokens).map(([sym, meta]) => ({
        symbol: sym,
        address: meta.address,
        decimals: meta.decimals,
        isCustom: false,
      }));

      if (chainKey === targetChains[0]) {
        for (const ct of validCustom) {
          if (!tokenEntries.some((e) => e.address.toLowerCase() === ct.toLowerCase())) {
            tokenEntries.push({ symbol: null, address: ct, decimals: null, isCustom: true });
          }
        }
      }

      const [nativeRes, ...tokResults] = await Promise.allSettled([
        nativeBalPromise,
        ...tokenEntries.map(async (t) => {
          const balCall = await rpcCall(
            chainKey,
            "eth_call",
            [{ to: t.address, data: callData }, "latest"],
            { fetchFn }
          );
          let symbol = t.symbol;
          let decimals = t.decimals;
          if (t.isCustom) {
            const [symRes, decRes] = await Promise.allSettled([
              rpcCall(chainKey, "eth_call", [{ to: t.address, data: "0x95d89b41" }, "latest"], { fetchFn }),
              rpcCall(chainKey, "eth_call", [{ to: t.address, data: "0x313ce567" }, "latest"], { fetchFn }),
            ]);
            symbol =
              symRes.status === "fulfilled" ? decodeAbiString(symRes.value.result) || "ERC20" : "ERC20";
            decimals =
              decRes.status === "fulfilled"
                ? Math.min(36, Math.max(0, Number(hexToBigInt(decRes.value.result))))
                : 18;
          }
          const raw = hexToBigInt(balCall.result);
          const balance = formatUnits(raw, decimals);
          const usdPrice =
            symbol === "USDC" || symbol === "USDT" ? 1 : symbol === "WETH" ? spots.ETH : 0;
          return {
            symbol,
            contract: t.address,
            decimals,
            balance,
            usdValue: Number((balance * usdPrice).toFixed(4)),
            isCustom: t.isCustom,
          };
        }),
      ]);

      const nativeRaw = nativeRes.status === "fulfilled" ? hexToBigInt(nativeRes.value.result) : 0n;
      const nativeBal = formatUnits(nativeRaw, 18);
      const nativeUsd = Number((nativeBal * (spots[cfg.nativeSymbol] || spots.ETH)).toFixed(4));

      const tokens = [];
      for (const tr of tokResults) {
        if (tr.status !== "fulfilled") continue;
        if (!includeZero && tr.value.balance === 0) continue;
        tokens.push(tr.value);
      }

      const stableUsd = tokens
        .filter((t) => t.symbol === "USDC" || t.symbol === "USDT")
        .reduce((acc, t) => acc + t.usdValue, 0);
      const wethUsd = tokens
        .filter((t) => t.symbol === "WETH")
        .reduce((acc, t) => acc + t.usdValue, 0);

      return {
        chain: chainKey,
        chainName: cfg.name,
        chainId: cfg.chainId,
        native: {
          symbol: cfg.nativeSymbol,
          balance: nativeBal,
          usdValue: nativeUsd,
          gasReady: nativeBal >= 0.0001,
        },
        tokens,
        chainTotalUsd: Number((nativeUsd + stableUsd + wethUsd).toFixed(4)),
      };
    })
  );

  const totalNativeUsd = Number(perChain.reduce((a, c) => a + c.native.usdValue, 0).toFixed(4));
  const totalStablecoinUsd = Number(
    perChain
      .reduce(
        (a, c) =>
          a +
          c.tokens
            .filter((t) => t.symbol === "USDC" || t.symbol === "USDT")
            .reduce((s, t) => s + t.usdValue, 0),
        0
      )
      .toFixed(4)
  );
  const totalPortfolioUsd = Number(perChain.reduce((a, c) => a + c.chainTotalUsd, 0).toFixed(4));

  const baseChain = perChain.find((c) => c.chain === "base");
  const baseUsdc = baseChain?.tokens.find((t) => t.symbol === "USDC")?.balance || 0;
  const baseEth = baseChain?.native.balance || 0;

  const out = {
    ok: true,
    address: normAddr,
    timestamp: new Date().toISOString(),
    spotSource: spots.source,
    summary: {
      totalPortfolioUsd,
      totalStablecoinUsd,
      totalNativeUsd,
      baseUsdcBalance: baseUsdc,
      baseNativeEth: baseEth,
      x402Capacity: {
        callsAt001Usd: Math.floor(baseUsdc / 0.001),
        callsAt005Usd: Math.floor(baseUsdc / 0.005),
        baseGasStatus: baseEth >= 0.0001 ? "GAS_READY" : "EIP3009_GASLESS_ONLY",
      },
    },
    chains: perChain,
  };
  const result = {
    ...out,
    auditReceipt: {
      algorithm: "sha256",
      digest: sha256Receipt(out),
      source: "live_rpc",
    },
  };
  if (useCache) CACHE.set(cacheKey, { ts: now, data: result });
  return result;
}

export function validateChainParam(chain) {
  if (!chain) return null;
  if (String(chain).toLowerCase() === "all") return null;
  return normalizeChainKey(chain) ? null : "Unsupported chain (use base, arbitrum, optimism, polygon, ethereum, or all)";
}

export function validateAddressParam(address) {
  if (!isValidEvmAddress(address)) {
    return "Invalid or missing EVM address (expected 0x + 40 hex characters)";
  }
  return null;
}

export function getSampleBaseGas() {
  const sample = {
    ok: true,
    service: "GasPulse Base & L2 Fee Oracle",
    timestamp: "2026-12-12T04:00:00.000Z",
    primaryChain: "base",
    primary: {
      chain: "base",
      chainName: "Base Mainnet",
      chainId: 8453,
      nativeSymbol: "ETH",
      nativeSpotUsd: 3150,
      spotSource: "sample_calibrated",
      blockTimeSec: 2,
      rpcUsed: "https://mainnet.base.org",
      source: "sample_calibrated",
      blockNumber: 24198420,
      gasPriceGwei: 0.0084,
      currentBaseFeeGwei: 0.0052,
      nextBlockBaseFeeGwei: 0.0054,
      trailingBaseMedianGwei: 0.0051,
      spikeRatio: 1.059,
      spikeStatus: "NORMAL",
      priorityFeePercentilesGwei: { p25: 0.001, p50: 0.0022, p75: 0.0055, p90: 0.014 },
      recommendedMaxPriorityFeeGwei: 0.0022,
      recommendedMaxFeePerGasGwei: 0.00895,
      tierEffectiveGasGwei: {
        economy: 0.0064,
        standard: 0.0076,
        fast: 0.0109,
        urgent: 0.0194,
      },
      actionCostsUsd: {
        ethTransfer: { gasLimit: 21000, l2ExecutionUsd: 0.000503, l1DataFeeUsd: 0.00027, totalUsd: 0.000773, totalNative: 2.45e-7 },
        erc20Transfer: { gasLimit: 65000, l2ExecutionUsd: 0.001556, l1DataFeeUsd: 0.000367, totalUsd: 0.001923, totalNative: 6.1e-7 },
        x402Settle: { gasLimit: 92000, l2ExecutionUsd: 0.002202, l1DataFeeUsd: 0.001554, totalUsd: 0.003756, totalNative: 1.192e-6 },
        uniswapV3Swap: { gasLimit: 150000, l2ExecutionUsd: 0.003591, l1DataFeeUsd: 0.001382, totalUsd: 0.004973, totalNative: 1.579e-6 },
        contractDeploy: { gasLimit: 450000, l2ExecutionUsd: 0.010773, l1DataFeeUsd: 0.012953, totalUsd: 0.023726, totalNative: 7.532e-6 },
      },
    },
  };
  return { ...sample, auditReceipt: { algorithm: "sha256", digest: sha256Receipt(sample), source: "sample_calibrated" } };
}

export function getSampleEstimate() {
  const sample = {
    ok: true,
    timestamp: "2026-12-12T04:00:00.000Z",
    params: { gasLimit: 65000, calldataBytes: 128, urgency: "standard", maxUsdBudget: 0.05 },
    cheapestChain: "arbitrum",
    cheapestUsd: 0.00185,
    savingsVsEthereumPct: 99.84,
    comparisons: [
      { chain: "arbitrum", chainName: "Arbitrum One", chainId: 42161, spikeStatus: "NORMAL", effectiveGasGwei: 0.01, gasLimit: 65000, l2ExecutionUsd: 0.00185, l1DataFeeUsd: 0, totalUsd: 0.00185, withinBudget: true },
      { chain: "base", chainName: "Base Mainnet", chainId: 8453, spikeStatus: "NORMAL", effectiveGasGwei: 0.0076, gasLimit: 65000, l2ExecutionUsd: 0.001556, l1DataFeeUsd: 0.000691, totalUsd: 0.002247, withinBudget: true },
      { chain: "optimism", chainName: "Optimism", chainId: 10, spikeStatus: "NORMAL", effectiveGasGwei: 0.0085, gasLimit: 65000, l2ExecutionUsd: 0.00174, l1DataFeeUsd: 0.000691, totalUsd: 0.002431, withinBudget: true },
      { chain: "polygon", chainName: "Polygon PoS", chainId: 137, spikeStatus: "NORMAL", effectiveGasGwei: 32.5, gasLimit: 65000, l2ExecutionUsd: 0.000887, l1DataFeeUsd: 0, totalUsd: 0.000887, withinBudget: true },
      { chain: "ethereum", chainName: "Ethereum Mainnet", chainId: 1, spikeStatus: "NORMAL", effectiveGasGwei: 5.8, gasLimit: 65000, l2ExecutionUsd: 1.18755, l1DataFeeUsd: 0, totalUsd: 1.18755, withinBudget: false },
    ].sort((a, b) => a.totalUsd - b.totalUsd),
  };
  return { ...sample, auditReceipt: { algorithm: "sha256", digest: sha256Receipt(sample) } };
}

export function getSampleBalances() {
  const sample = {
    ok: true,
    address: "0x240c74a953fc04fe8cd713c68b53e94d9b449f8c",
    timestamp: "2026-12-12T04:00:00.000Z",
    spotSource: "sample_calibrated",
    summary: {
      totalPortfolioUsd: 291.32,
      totalStablecoinUsd: 229.0,
      totalNativeUsd: 62.32,
      baseUsdcBalance: 0.29,
      baseNativeEth: 0,
      x402Capacity: {
        callsAt001Usd: 290,
        callsAt005Usd: 58,
        baseGasStatus: "EIP3009_GASLESS_ONLY",
      },
    },
    chains: [
      {
        chain: "base",
        chainName: "Base Mainnet",
        chainId: 8453,
        native: { symbol: "ETH", balance: 0, usdValue: 0, gasReady: false },
        tokens: [{ symbol: "USDC", contract: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6, balance: 0.29, usdValue: 0.29, isCustom: false }],
        chainTotalUsd: 0.29,
      },
      {
        chain: "polygon",
        chainName: "Polygon PoS",
        chainId: 137,
        native: { symbol: "POL", balance: 0, usdValue: 0, gasReady: false },
        tokens: [{ symbol: "USDC", contract: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6, balance: 9.14, usdValue: 9.14, isCustom: false }],
        chainTotalUsd: 9.14,
      },
      {
        chain: "ethereum",
        chainName: "Ethereum Mainnet",
        chainId: 1,
        native: { symbol: "ETH", balance: 0.019853, usdValue: 62.54, gasReady: true },
        tokens: [
          { symbol: "USDC", contract: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6, balance: 0.17, usdValue: 0.17, isCustom: false },
          { symbol: "USDT", contract: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6, balance: 219.4, usdValue: 219.4, isCustom: false },
        ],
        chainTotalUsd: 282.11,
      },
    ],
  };
  return { ...sample, auditReceipt: { algorithm: "sha256", digest: sha256Receipt(sample), source: "sample_calibrated" } };
}
