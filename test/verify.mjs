import assert from "node:assert/strict";
import http from "node:http";
import { spawnSync } from "node:child_process";
import {
  computeFeeStatsFromHistory,
  decodeAbiString,
  estimateTxCostUsd,
  getSampleBalances,
  getSampleBaseGas,
  getSampleEstimate,
  normalizeChainKey,
} from "../src/gasEngine.js";
import { routeRequest } from "../src/router.js";
import { buildSampleZipBuffer, buildZipBuffer, extractMatchingStablecoinTransfer, verifyKitToken } from "../src/txVerifier.js";
import { EVM_PAYMENT_CHAINS, PAY_TO_ADDRESS } from "../src/config.js";

async function runTests() {
  // 1. Chain normalization & fee percentile math
  assert.equal(normalizeChainKey("eth"), "ethereum");
  assert.equal(normalizeChainKey("arb"), "arbitrum");
  assert.equal(normalizeChainKey("invalid"), null);

  const feeStats = computeFeeStatsFromHistory(
    {
      baseFeePerGas: ["0x5f5e100", "0x5f5e100", "0x5f5e100", "0xbebc200"],
      reward: [
        ["0x3b9aca0", "0x7735940", "0xee6b280", "0x1dcd6500"],
        ["0x3b9aca0", "0x7735940", "0xee6b280", "0x1dcd6500"],
      ],
    },
    "0x7735940",
    "0x100"
  );
  assert.equal(feeStats.blockNumber, 256);
  assert.equal(feeStats.spikeStatus, "ELEVATED");
  assert.ok(feeStats.priorityFeePercentilesGwei.p50 > feeStats.priorityFeePercentilesGwei.p25);

  // 2. OP-Stack L1+L2 USD cost estimation & ABI string decode
  const cost = estimateTxCostUsd({
    chainKey: "base",
    effectiveGasGwei: 0.01,
    nativeSpotUsd: 3000,
    gasLimit: 65000,
    calldataBytes: 128,
    l1BaseFeeGwei: 5.0,
  });
  assert.ok(cost.totalUsd > 0 && cost.l1DataFeeUsd > 0 && cost.l2ExecutionUsd > 0);
  const mkrHex = "0x" + Buffer.from("MKR").toString("hex").padEnd(64, "0");
  assert.equal(decodeAbiString(mkrHex), "MKR");

  // 3. Calibrated samples
  assert.equal(getSampleBaseGas().primary.chain, "base");
  assert.equal(getSampleEstimate().comparisons.length, 5);
  assert.equal(getSampleBalances().summary.baseUsdcBalance, 0.29);

  // 4. ZIP builder & 5-chain USDT receipt matcher
  const zip = buildZipBuffer();
  const sampleZip = buildSampleZipBuffer();
  assert.equal(zip.slice(0, 2).toString("utf8"), "PK");
  assert.equal(sampleZip.slice(0, 2).toString("utf8"), "PK");

  const usdtAddr = EVM_PAYMENT_CHAINS.arbitrum.tokens.USDT.address;
  const fakeReceipt = {
    status: "0x1",
    logs: [
      {
        address: usdtAddr,
        topics: [
          "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
          "0x0000000000000000000000001111111111111111111111111111111111111111",
          `0x000000000000000000000000${PAY_TO_ADDRESS.slice(2).toLowerCase()}`,
        ],
        data: "0x" + (19_000_000n).toString(16),
      },
    ],
  };
  const matched = extractMatchingStablecoinTransfer(fakeReceipt, EVM_PAYMENT_CHAINS.arbitrum);
  assert.equal(matched?.underpaid, false);
  assert.equal(matched?.tokenSymbol, "USDT");
  assert.equal(matched?.amountUsd, 19);
  assert.equal(verifyKitToken("bad.token").valid, false);

  // 5. HTTP server & x402-first & MCP tests
  const server = http.createServer((req, res) => routeRequest(req, res));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;

  try {
    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.ok(html.includes("https://dashboard.psyverse.fun/tracker.js"));

    const headHome = await fetch(`${base}/`, { method: "HEAD" });
    assert.equal(headHome.status, 200);

    for (const p of [
      "/api/health",
      "/api/sample/gas",
      "/api/sample/estimate",
      "/api/sample/balances",
      "/api/sample-kit",
      "/.well-known/x402.json",
      "/.well-known/mcp.json",
      "/openapi.json",
      "/llms.txt",
      "/sitemap.xml",
      "/robots.txt",
      "/badge.svg",
      "/report",
    ]) {
      const r = await fetch(`${base}${p}`);
      assert.equal(r.status, 200, `Expected 200 on ${p}`);
    }

    for (const p of ["/api/gas/base", "/api/gas/estimate", "/api/erc20/balances"]) {
      const r = await fetch(`${base}${p}`);
      assert.equal(r.status, 402, `Expected 402 on ${p}`);
      assert.ok(r.headers.get("payment-required"), `Missing PAYMENT-REQUIRED on ${p}`);
      assert.ok(r.headers.get("access-control-expose-headers")?.includes("PAYMENT-REQUIRED"));
    }

    const mcpList = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });
    assert.equal(mcpList.status, 200);
    const mcpData = await mcpList.json();
    assert.equal(mcpData.result.tools.length, 6);
    assert.ok(mcpData.result.tools.every((t) => t.annotations?.readOnlyHint === true));
  } finally {
    server.close();
  }

  // 6. stdio MCP CLI round-trip
  const cli = spawnSync("node", ["bin/cli.mjs", "--stdio"], {
    input: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/list", params: {} }) + "\n",
    encoding: "utf8",
  });
  assert.equal(cli.status, 0);
  assert.equal(JSON.parse(cli.stdout.trim()).result.tools.length, 6);

  console.log("GasPulse x402 verification suite passed (6/6 assertions).");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
