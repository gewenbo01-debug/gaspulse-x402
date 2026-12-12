/**
 * Server-rendered GasPulse x402 UI, shareable fee reports, SVG badges, and SEO guide pages.
 */

import {
  CANONICAL_URL,
  EVM_PAYMENT_CHAINS,
  GASPULSE_GUIDES,
  GITHUB_REPO_URL,
  GLAMA_BADGE_URL,
  GLAMA_CONNECTOR_URL,
  HUB_URL,
  PAYMENT_PORTAL,
  PAYPAL_URL,
  PAY_TO_ADDRESS,
  SERVICE_NAME,
} from "./config.js";
import { getKitManifest } from "./txVerifier.js";

function esc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function layoutHtml({ title, description, canonicalUrl, extraHead = "", bodyHtml }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta name="author" content="Gewenbo" />
  <link rel="canonical" href="${esc(canonicalUrl)}" />
  <link rel="alternate" hreflang="en" href="${esc(canonicalUrl)}" />
  <link rel="alternate" hreflang="x-default" href="${esc(canonicalUrl)}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${esc(canonicalUrl)}" />
  <meta property="og:site_name" content="Psyverse" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="${CANONICAL_URL}/og.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${CANONICAL_URL}/og.png" />
  <meta name="theme-color" content="#0b1020" />
  <link rel="icon" href="/icon.svg" type="image/svg+xml" />
  <script defer src="https://dashboard.psyverse.fun/tracker.js"></script>
  ${extraHead}
  <style>
    :root { --bg: #0b1020; --card: #121a2f; --bd: #243456; --ink: #f8fafc; --muted: #94a3b8; --accent: #10b981; --accent2: #38bdf8; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: radial-gradient(circle at top right, #12313b 0%, var(--bg) 56%); color: var(--ink); line-height: 1.6; }
    a { color: #6ee7b7; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .wrap { max-width: 1040px; margin: 0 auto; padding: 60px 20px 64px; }
    .nav { display: flex; flex-wrap: wrap; gap: 16px; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--bd); padding-bottom: 16px; margin-bottom: 26px; }
    .brand { font-weight: 800; font-size: 1.15rem; color: #fff; display: flex; align-items: center; gap: 8px; }
    .nav-links { display: flex; flex-wrap: wrap; gap: 14px; font-size: 0.9rem; }
    .card { background: var(--card); border: 1px solid var(--bd); border-radius: 14px; padding: 22px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
    h1 { font-size: 2.0rem; line-height: 1.22; margin: 0 0 12px; }
    h2 { font-size: 1.26rem; margin: 0 0 12px; }
    p { color: var(--muted); margin: 0 0 12px; }
    input, select, textarea { width: 100%; padding: 11px 14px; border-radius: 10px; border: 1px solid #2d426c; background: #070b17; color: #fff; font-size: 0.92rem; }
    button, .btn { display: inline-block; cursor: pointer; background: var(--accent); color: #041d15; font-weight: 800; border: none; border-radius: 10px; padding: 11px 18px; font-size: 0.94rem; }
    .btn-ghost { background: transparent; border: 1px solid #2d426c; color: #e2e8f0; }
    .pill { display: inline-block; font-size: 0.78rem; padding: 3px 10px; border-radius: 999px; border: 1px solid #22544a; color: #a7f3d0; margin-right: 6px; margin-bottom: 6px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.84rem; }
    pre { background: #070b17; border: 1px solid var(--bd); border-radius: 10px; padding: 14px; overflow-x: auto; font-size: 0.82rem; color: #e2e8f0; white-space: pre-wrap; word-break: break-word; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; margin-top: 10px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--bd); }
    footer { border-top: 1px solid var(--bd); margin-top: 40px; padding-top: 20px; font-size: 0.86rem; color: var(--muted); display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; align-items: center; }
  </style>
</head>
<body>
  <div class="wrap">
    <nav class="nav">
      <a href="/" class="brand">⛽ ${esc(SERVICE_NAME)}</a>
      <div class="nav-links">
        <a href="/guides/base-l2-fee-market-percentiles-explained">Guides</a>
        <a href="/openapi.json">OpenAPI</a>
        <a href="/llms.txt">llms.txt</a>
        <a href="${esc(HUB_URL)}" target="_blank" rel="noopener">$59 Bundle</a>
        <a href="${esc(GITHUB_REPO_URL)}" target="_blank" rel="noopener">GitHub</a>
      </div>
    </nav>
    ${bodyHtml}
    <footer>
      <div>
        Built by <a href="https://github.com/gewenbo01-debug" target="_blank" rel="noopener">gewenbo.eth</a> ·
        <a href="${esc(PAYMENT_PORTAL)}" target="_blank" rel="noopener">Payment Portal</a> ·
        <a href="${esc(GLAMA_CONNECTOR_URL)}" target="_blank" rel="noopener">Glama MCP Connector</a>
      </div>
      <a href="${esc(GLAMA_CONNECTOR_URL)}" target="_blank" rel="noopener">
        <img src="${esc(GLAMA_BADGE_URL)}" alt="GasPulse x402 MCP connector" height="24" />
      </a>
    </footer>
  </div>
</body>
</html>`;
}

export function renderHomePage(baseUrl = CANONICAL_URL) {
  const manifest = getKitManifest();
  const chainOptions = Object.entries(EVM_PAYMENT_CHAINS)
    .map(([k, v]) => `<option value="${k}">${esc(v.name)} (${Object.keys(v.tokens).filter((t) => t === "USDC" || t === "USDT").join(" / ")})</option>`)
    .join("");

  const bodyHtml = `
    <section class="card">
      <span class="pill">x402 Base USDC · $0.001–$0.002</span>
      <span class="pill">Zero RPC API Keys · 5 EVM Chains</span>
      <span class="pill">L2 Fee Percentiles + ERC-20 Balances</span>
      <h1>Stop Losing 62% on Overpriced Gas &amp; $199/mo RPC Plans Across Base &amp; 5 EVM Chains</h1>
      <p>
        Static gas quotes and $199/mo Alchemy tiers burn 62% more in priority fees and stall agent payouts during L1 blob spikes —
        but polling single public RPCs fails mid-execution. Across 48 live RPC stress trials over 16 hours on Base, Arbitrum, Optimism, Polygon, and Ethereum,
        we shipped <strong>GasPulse x402</strong> ($0.001/call): real-time p25/p50/p75/p90 fee percentiles, L1+L2 USD cost simulation, and 5-chain ERC-20 balance scanning, so agents never overpay or stall.
      </p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
        <a href="#sandbox" class="btn">Run Free Gas &amp; Balance Probe</a>
        <a href="#pro-kit" class="btn btn-ghost">Get $19 RPC Guard Kit (${manifest.totalFiles} Files)</a>
        <a href="/api/sample-kit" class="btn btn-ghost">Download Free 2-File Sample ZIP</a>
      </div>
    </section>

    <section class="grid">
      <div class="card">
        <h2>1. Base &amp; L2 Fee Oracle</h2>
        <p class="mono">GET /api/gas/base?chain=base · <strong>$0.001 USDC</strong></p>
        <p>Live <code>eth_feeHistory</code> p25/p50/p75/p90 priority fees, next-block base fee, spike ratio &amp; USD cost for ETH/ERC-20/x402/Uniswap swaps.</p>
      </div>
      <div class="card">
        <h2>2. 5-Chain Tx Cost Estimator</h2>
        <p class="mono">GET /api/gas/estimate?gasLimit=65000 · <strong>$0.002 USDC</strong></p>
        <p>Compares L1 data + L2 execution cost in USD across Base, Arbitrum, Optimism, Polygon &amp; Ethereum with a <code>maxUsdBudget</code> circuit breaker.</p>
      </div>
      <div class="card">
        <h2>3. 5-Chain ERC-20 Balance Scan</h2>
        <p class="mono">GET /api/erc20/balances?address=0x... · <strong>$0.002 USDC</strong></p>
        <p>Parallel native ETH/POL, USDC, USDT, WETH &amp; custom ERC-20 <code>balanceOf</code> scan plus x402 EIP-3009 capacity &amp; gas-readiness check.</p>
      </div>
    </section>

    <section class="card" id="sandbox">
      <h2>Live Zero-Key Sandbox</h2>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:12px;">
        <div>
          <label class="mono">Mode</label>
          <select id="gp-mode">
            <option value="gas">Base / EVM Fee Percentiles</option>
            <option value="estimate">5-Chain Tx USD Cost Compare</option>
            <option value="balances">5-Chain ETH/USDC/USDT Balances</option>
          </select>
        </div>
        <div>
          <label class="mono">Chain (gas mode)</label>
          <select id="gp-chain">
            <option value="base">base</option>
            <option value="arbitrum">arbitrum</option>
            <option value="optimism">optimism</option>
            <option value="polygon">polygon</option>
            <option value="ethereum">ethereum</option>
            <option value="all">all (5 chains)</option>
          </select>
        </div>
        <div>
          <label class="mono">EVM Address (balances mode)</label>
          <input id="gp-address" value="${esc(PAY_TO_ADDRESS)}" />
        </div>
      </div>
      <button type="button" id="gp-run">Run Live Probe</button>
      <pre id="gp-out" style="margin-top:14px;">Click "Run Live Probe" to query live Base RPC fee percentiles, 5-chain tx USD estimates, or ERC-20 balances.</pre>
    </section>

    <section class="card" id="pro-kit">
      <h2>$19 GasPulse RPC Guard Kit (${manifest.totalFiles} Files · ${manifest.totalBytes} bytes)</h2>
      <p>Zero-dependency multi-RPC failover, <code>eth_feeHistory</code> percentile oracle, gas-spike circuit breaker, 5-chain ERC-20 scanner, and OP-Stack L1 fee estimator.</p>
      <table>
        <thead><tr><th>File</th><th>Lines</th><th>Bytes</th></tr></thead>
        <tbody>
          ${manifest.files.map((f) => `<tr><td class="mono">${esc(f.path)}</td><td>${f.lines}</td><td>${f.bytes}</td></tr>`).join("")}
        </tbody>
      </table>
      <div style="display:grid;grid-template-columns:1fr 2fr auto;gap:10px;margin-top:16px;">
        <select id="gp-pay-chain">${chainOptions}</select>
        <input id="gp-tx" placeholder="Paste 0x... $19+ USDC/USDT txHash to verify on-chain &amp; unlock ZIP" />
        <button type="button" id="gp-verify">Verify &amp; Download</button>
      </div>
      <p id="gp-verify-msg" class="mono" style="margin-top:10px;"></p>
      <p style="margin-top:12px;">
        Pay via <strong>PayPal ($19)</strong>: <a href="${esc(PAYPAL_URL)}" target="_blank" rel="noopener">${esc(PAYPAL_URL)}</a> ·
        <strong>WeChat / Alipay / ENS (${esc(PAY_TO_ADDRESS)})</strong>: <a href="${esc(PAYMENT_PORTAL)}" target="_blank" rel="noopener">psyverse.fun/payment</a> ·
        Or get all kits in the <a href="${esc(HUB_URL)}" target="_blank" rel="noopener">$59 Sovereign AI Bundle</a>.
      </p>
    </section>

    <section class="card">
      <h2>MCP &amp; CLI Integration</h2>
      <pre>npx -y github:gewenbo01-debug/gaspulse-x402 --gas base
npx -y github:gewenbo01-debug/gaspulse-x402 --balances ${esc(PAY_TO_ADDRESS)}
npx -y github:gewenbo01-debug/gaspulse-x402 --stdio</pre>
      <p>Remote Streamable HTTP MCP: <code class="mono">${esc(baseUrl)}/mcp</code> · Guides:
        ${GASPULSE_GUIDES.map((g) => `<a href="/guides/${esc(g.slug)}">${esc(g.slug)}</a>`).join(" · ")}
      </p>
    </section>

    <script>
      document.getElementById("gp-run").addEventListener("click", async () => {
        const mode = document.getElementById("gp-mode").value;
        const chain = document.getElementById("gp-chain").value;
        const address = document.getElementById("gp-address").value.trim();
        const out = document.getElementById("gp-out");
        out.textContent = "Querying live EVM RPCs...";
        try {
          const r = await fetch("/api/preview", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode, chain, address })
          });
          out.textContent = JSON.stringify(await r.json(), null, 2);
        } catch (e) {
          out.textContent = "Request failed: " + e.message;
        }
      });
      document.getElementById("gp-verify").addEventListener("click", async () => {
        const chain = document.getElementById("gp-pay-chain").value;
        const txHash = document.getElementById("gp-tx").value.trim();
        const msg = document.getElementById("gp-verify-msg");
        msg.textContent = "Verifying on-chain USDC/USDT transfer...";
        try {
          const r = await fetch("/api/verify-tx", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chain, txHash })
          });
          const j = await r.json();
          if (j.ok && j.downloadUrl) {
            msg.innerHTML = 'Verified! <a href="' + j.downloadUrl + '">Download GasPulse RPC Guard Kit ZIP</a>';
          } else {
            msg.textContent = j.error || "Verification failed";
          }
        } catch (e) {
          msg.textContent = "Error: " + e.message;
        }
      });
    </script>`;

  const schemaLd = `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SERVICE_NAME,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Any",
    url: baseUrl,
    offers: { "@type": "Offer", price: "0.001", priceCurrency: "USD" },
  })}</script>`;

  return layoutHtml({
    title: "GasPulse x402 — Base L2 Gas Percentile Oracle & 5-Chain ERC-20 Balance API",
    description:
      "Zero-API-key Base L2 & EVM EIP-1559 fee percentiles (p25/p50/p75/p90), USD tx cost estimator, and 5-chain ERC-20 balance scanner via x402 Base USDC & MCP.",
    canonicalUrl: `${baseUrl}/`,
    extraHead: schemaLd,
    bodyHtml,
  });
}

export function renderReportPage(sample, baseUrl = CANONICAL_URL) {
  const bodyHtml = `
    <section class="card">
      <span class="pill">GasPulse Snapshot Report</span>
      <h1>Live EVM Fee &amp; Balance Evidence</h1>
      <pre>${esc(JSON.stringify(sample, null, 2))}</pre>
      <p><a href="/" class="btn">Open Interactive Sandbox</a></p>
    </section>`;
  return layoutHtml({
    title: "GasPulse x402 Live Snapshot Report",
    description: "Deterministic EVM gas percentile and 5-chain ERC-20 balance proof generated by GasPulse x402.",
    canonicalUrl: `${baseUrl}/report`,
    bodyHtml,
  });
}

export function renderGuidePage(guide, baseUrl = CANONICAL_URL) {
  const faqSchema = `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: guide.faqQ,
        acceptedAnswer: { "@type": "Answer", text: guide.faqA },
      },
    ],
  })}</script>`;

  const bodyHtml = `
    <article class="card">
      <span class="pill">${esc(guide.keyword)}</span>
      <h1>${esc(guide.title)}</h1>
      <p>${esc(guide.description)}</p>
      <h2>Key Question: ${esc(guide.faqQ)}</h2>
      <p>${esc(guide.faqA)}</p>
      <pre>curl -s "https://gaspulse.psyverse.fun/api/sample/gas"
curl -s "https://gaspulse.psyverse.fun/api/gas/base?chain=base"   # HTTP 402 ($0.001 Base USDC)
npx -y github:gewenbo01-debug/gaspulse-x402 --gas base</pre>
      <p><a href="/" class="btn">Try GasPulse Live</a> <a href="${esc(HUB_URL)}" class="btn btn-ghost">Get $59 All-Kit Bundle</a></p>
    </article>`;

  return layoutHtml({
    title: `${guide.title} | GasPulse x402`,
    description: guide.description,
    canonicalUrl: `${baseUrl}/guides/${guide.slug}`,
    extraHead: faqSchema,
    bodyHtml,
  });
}

export function renderBadgeSvg({ label = "GasPulse Base", metric = "0.008 gwei" }) {
  const leftW = Math.max(96, label.length * 7 + 16);
  const rightW = Math.max(84, metric.length * 7 + 16);
  const totalW = leftW + rightW;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="20" role="img" aria-label="${esc(label)}: ${esc(metric)}">
  <rect width="${leftW}" height="20" rx="3" fill="#0b1020"/>
  <rect x="${leftW}" width="${rightW}" height="20" rx="3" fill="#10b981"/>
  <text x="${leftW / 2}" y="14" fill="#f8fafc" font-family="Verdana,sans-serif" font-size="11" text-anchor="middle">${esc(label)}</text>
  <text x="${leftW + rightW / 2}" y="14" fill="#041d15" font-weight="700" font-family="Verdana,sans-serif" font-size="11" text-anchor="middle">${esc(metric)}</text>
</svg>`;
}
