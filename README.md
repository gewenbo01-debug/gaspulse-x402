# GasPulse x402

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-gewenbo01-debug-gaspulse-x402-58038df8/badge.svg)](https://www.tensorblock.co/mcp/servers/github-gewenbo01-debug-gaspulse-x402-58038df8)

Zero-API-key **Base L2 & EVM EIP-1559 Gas Percentile Oracle**, **5-Chain Transaction USD Cost Estimator**, and **5-Chain ERC-20 Balance Scanner** over Base Mainnet USDC (`x402`) and Streamable HTTP / stdio MCP.

## Links

- **Live:** [gaspulse.psyverse.fun](https://gaspulse.psyverse.fun)
- **GitHub:** [github.com/gewenbo01-debug/gaspulse-x402](https://github.com/gewenbo01-debug/gaspulse-x402)
- **MCP Endpoint:** `https://gaspulse.psyverse.fun/mcp`
- **All-43-Kit Bundle:** [sovereign-ai.psyverse.fun](https://sovereign-ai.psyverse.fun)
- **Payment Portal:** [psyverse.fun/payment](https://psyverse.fun/payment)

## Endpoints

| Endpoint | Method | Price | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/gas/base` | `GET`/`POST` | `$0.001` Base USDC | Live Base/EVM `eth_feeHistory` p25/p50/p75/p90 percentiles, spike ratio & USD action costs |
| `/api/gas/estimate` | `GET`/`POST` | `$0.002` Base USDC | 5-chain tx USD cost comparison, cheapest chain & `maxUsdBudget` guard |
| `/api/erc20/balances` | `GET`/`POST` | `$0.002` Base USDC | 5-chain native ETH/POL, USDC, USDT, WETH & custom ERC-20 balances + x402 capacity |
| `/api/preview` | `GET`/`POST` | Free | Live browser/API probe for all 3 engines |
| `/mcp` | `POST` | Free + x402 | Streamable HTTP MCP server (6 read-only annotated tools) |

## Quick CLI & Local MCP

```bash
npx -y github:gewenbo01-debug/gaspulse-x402 --sample
npx -y github:gewenbo01-debug/gaspulse-x402 --gas base
npx -y github:gewenbo01-debug/gaspulse-x402 --balances 0x240C74A953Fc04Fe8cD713c68b53e94d9b449F8C
npx -y github:gewenbo01-debug/gaspulse-x402 --stdio
```

## About

Part of the [Psyverse](https://psyverse.fun) autonomous developer infrastructure portfolio by [Gewenbo](https://psyverse.fun/payment).
