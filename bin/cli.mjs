#!/usr/bin/env node
import readline from "node:readline";
import {
  estimateMultiChainTx,
  fetchErc20Balances,
  getBaseGasReport,
  getSampleBalances,
  getSampleBaseGas,
  getSampleEstimate,
} from "../src/gasEngine.js";
import { handleMcpRequest } from "../src/mcp.js";

const args = process.argv.slice(2);

if (args.includes("--stdio")) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const rpc = JSON.parse(trimmed);
      const out = await handleMcpRequest(rpc);
      if (out !== null) process.stdout.write(JSON.stringify(out) + "\n");
    } catch (err) {
      process.stdout.write(
        JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: err.message } }) + "\n"
      );
    }
  });
} else if (args.includes("--sample")) {
  console.log(JSON.stringify({ gas: getSampleBaseGas(), estimate: getSampleEstimate(), balances: getSampleBalances() }, null, 2));
} else if (args.includes("--gas")) {
  const idx = args.indexOf("--gas");
  const chain = args[idx + 1] && !args[idx + 1].startsWith("--") ? args[idx + 1] : "base";
  const out = await getBaseGasReport({ chain: chain === "all" ? "base" : chain, includeAllChains: chain === "all" });
  console.log(JSON.stringify(out, null, 2));
} else if (args.includes("--estimate")) {
  const idx = args.indexOf("--estimate");
  const gasLimit = Number(args[idx + 1] && !args[idx + 1].startsWith("--") ? args[idx + 1] : 65000);
  const out = await estimateMultiChainTx({ gasLimit });
  console.log(JSON.stringify(out, null, 2));
} else if (args.includes("--balances")) {
  const idx = args.indexOf("--balances");
  const addr = args[idx + 1] || "0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C";
  const out = await fetchErc20Balances({ address: addr });
  console.log(JSON.stringify(out, null, 2));
} else {
  console.log(`GasPulse x402 CLI
Usage:
  gaspulse-x402 --sample
  gaspulse-x402 --gas [base|arbitrum|optimism|polygon|ethereum|all]
  gaspulse-x402 --estimate [gasLimit]
  gaspulse-x402 --balances <0xAddress>
  gaspulse-x402 --stdio`);
}
