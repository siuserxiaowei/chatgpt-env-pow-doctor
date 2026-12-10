#!/usr/bin/env node
/**
 * chatgpt-env-pow-doctor — Zero-dependency CLI for diagnosing ChatGPT / Codex / Gemini
 * PoW degradation, IP/ASN datacenter risk, region blocks (CN/HK/MO), latency & team VAT net cost.
 */

import {
  VERSION,
  calculateVatNetCost,
  interpretPowDifficulty,
  runDiagnostics,
} from "../lib/diagnostics.mjs";

function parseArgs(argv) {
  const args = {
    help: false,
    version: false,
    json: false,
    offline: false,
    noColor: Boolean(process.env.NO_COLOR) || !process.stdout.isTTY,
    timeoutMs: 5000,
    pow: null,
    vatCalc: false,
    seats: 5,
    unitPrice: 1520,
    taxRate: 0.03,
    normalUnitPrice: null,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "-h" || token === "--help") {
      args.help = true;
    } else if (token === "-v" || token === "--version") {
      args.version = true;
    } else if (token === "--json") {
      args.json = true;
    } else if (token === "--offline") {
      args.offline = true;
    } else if (token === "--no-color") {
      args.noColor = true;
    } else if (token === "--vat-calc") {
      args.vatCalc = true;
    } else if (token === "--pow" && argv[i + 1] !== undefined) {
      args.pow = argv[++i];
    } else if (token.startsWith("--pow=")) {
      args.pow = token.slice("--pow=".length);
    } else if (token === "--timeout" && argv[i + 1] !== undefined) {
      args.timeoutMs = Number(argv[++i]);
    } else if (token.startsWith("--timeout=")) {
      args.timeoutMs = Number(token.slice("--timeout=".length));
    } else if (token === "--seats" && argv[i + 1] !== undefined) {
      args.seats = Number(argv[++i]);
    } else if (token.startsWith("--seats=")) {
      args.seats = Number(token.slice("--seats=".length));
    } else if (token === "--unit-price" && argv[i + 1] !== undefined) {
      args.unitPrice = Number(argv[++i]);
    } else if (token.startsWith("--unit-price=")) {
      args.unitPrice = Number(token.slice("--unit-price=".length));
    } else if (token === "--tax-rate" && argv[i + 1] !== undefined) {
      args.taxRate = Number(argv[++i]);
    } else if (token.startsWith("--tax-rate=")) {
      args.taxRate = Number(token.slice("--tax-rate=".length));
    } else if (token === "--normal-unit-price" && argv[i + 1] !== undefined) {
      args.normalUnitPrice = Number(argv[++i]);
    } else if (token.startsWith("--normal-unit-price=")) {
      args.normalUnitPrice = Number(token.slice("--normal-unit-price=".length));
    } else {
      throw new Error(`Unknown option: ${token}. Run with --help to see usage.`);
    }
  }

  if (!Number.isFinite(args.timeoutMs) || args.timeoutMs < 200) {
    throw new Error("--timeout must be a number >= 200 (milliseconds).");
  }
  return args;
}

function makeColorizer(noColor) {
  const wrap = (code) => (str) => (noColor ? String(str) : `\x1b[${code}m${str}\x1b[0m`);
  return {
    bold: wrap("1"),
    dim: wrap("2"),
    red: wrap("31"),
    green: wrap("32"),
    yellow: wrap("33"),
    blue: wrap("34"),
    cyan: wrap("36"),
    magenta: wrap("35"),
  };
}

function printHelp() {
  console.log(`chatgpt-env-pow-doctor v${VERSION}
Diagnose ChatGPT / Codex / Gemini PoW degradation, IP/ASN risk, region blocks & latency.

USAGE:
  chatgpt-doctor [options]
  node bin/chatgpt-doctor.mjs [options]

OPTIONS:
  --pow <hex>               Interpret OpenAI Sentinel PoW difficulty (e.g. 000032, 000008, 000002, 000000)
  --timeout <ms>            Network probe timeout in milliseconds (default: 5000)
  --offline                 Skip live network probes (useful with --pow for instant offline check)
  --json                    Output machine-readable JSON (great for CI / scripts / AI agents)
  --no-color                Disable ANSI terminal colors
  --vat-calc                Run China Enterprise VAT Net-Cost Estimator (no network needed)
    --seats <n>             Number of seats for --vat-calc (default: 5)
    --unit-price <rmb>      Tax-inclusive unit price in RMB (default: 1520)
    --tax-rate <rate>       VAT special invoice rate as decimal (default: 0.03, small-scale/micro-enterprise VAT special invoice)
    --normal-unit-price <n> Optional normal-invoice unit price for side-by-side comparison
  -v, --version             Print version
  -h, --help                Show this help

EXAMPLES:
  chatgpt-doctor
  chatgpt-doctor --pow 000002
  chatgpt-doctor --offline --pow 000032 --json
  chatgpt-doctor --timeout 3000 --json
  chatgpt-doctor --vat-calc --seats 5 --unit-price 1520 --tax-rate 0.03
`);
}

function renderVatDashboard(vat, c) {
  console.log("");
  console.log(c.bold(c.cyan("================================================================")));
  console.log(c.bold(c.cyan(`  Enterprise VAT Net-Cost Estimator (v${VERSION})`)));
  console.log(c.bold(c.cyan("================================================================")));
  console.log(`  Seats:                    ${c.bold(String(vat.seats))}`);
  console.log(`  Tax-Inclusive Unit Price: ${c.bold(`¥${vat.unitPrice.toFixed(2)}`)}`);
  console.log(`  VAT Special Invoice Rate: ${c.bold(vat.taxRatePercent)}`);
  console.log(c.dim("  --------------------------------------------------------------"));
  console.log(`  Gross Total (含税总额):      ${c.bold(`¥${vat.grossTotal.toFixed(2)}`)}`);
  console.log(`  Deductible Input VAT (进项): ${c.green(`-¥${vat.deductibleVatTotal.toFixed(2)}`)} (¥${vat.vatPerSeat.toFixed(2)} / seat)`);
  console.log(`  Net Cost Ex-Tax (实际成本):  ${c.bold(c.green(`¥${vat.netExTaxTotal.toFixed(2)}`))} (¥${vat.effectiveUnitNetCost.toFixed(2)} / seat)`);
  if (vat.normalComparison) {
    console.log(c.dim("  --------------------------------------------------------------"));
    console.log(`  Normal Invoice Total:       ¥${vat.normalComparison.normalGrossTotal.toFixed(2)} (¥${vat.normalComparison.normalUnitPrice.toFixed(2)} / seat)`);
    console.log(`  Comparison:                 ${c.yellow(vat.normalComparison.recommendation)}`);
  }
  console.log(c.dim("  --------------------------------------------------------------"));
  console.log(`  ${c.dim(vat.referenceNote)}`);
  console.log(`  ${c.dim(vat.disclaimer)}`);
  console.log(`  ${c.dim("Enterprise billing & VAT docs: https://payforgpt.com/qiye-caigou")}`);
  console.log("");
}

function renderHealthBar(score, c) {
  const filled = Math.round(score / 5);
  const empty = Math.max(0, 20 - filled);
  const bar = `${"█".repeat(filled)}${"░".repeat(empty)}`;
  if (score >= 85) return c.green(bar);
  if (score >= 70) return c.cyan(bar);
  if (score >= 50) return c.yellow(bar);
  return c.red(bar);
}

function renderDashboard(report, c) {
  const { health, trace, regionCheck, publicIp, ipRisk, exitConsistency, endpoints, powCheck } = report;

  console.log("");
  console.log(c.bold(c.cyan("================================================================")));
  console.log(c.bold(c.cyan(`  ChatGPT / Codex / Gemini Env & PoW Doctor  v${report.version}`)));
  console.log(c.bold(c.cyan("================================================================")));

  // Score Header
  const gradeColor =
    health.score >= 85 ? c.green : health.score >= 70 ? c.cyan : health.score >= 50 ? c.yellow : c.red;
  console.log(
    `  Health Score: ${gradeColor(c.bold(`${health.score}/100`))}  [${gradeColor(c.bold(`Grade ${health.grade}`))}]  ${gradeColor(health.status)}`
  );
  console.log(`  Meter:        [${renderHealthBar(health.score, c)}]  ${c.dim(`mode=${report.mode}`)}`);
  console.log("");

  // Check 1: Cloudflare Edge Trace
  if (report.mode === "live") {
    console.log(c.bold("  [1] Cloudflare Edge Trace (chatgpt.com/cdn-cgi/trace)"));
    if (trace) {
      const regBadge =
        regionCheck.status === "supported"
          ? c.green("SUPPORTED")
          : regionCheck.status === "unsupported"
            ? c.red("UNSUPPORTED")
            : c.yellow("UNKNOWN");
      console.log(
        `      Exit IP: ${c.bold(trace.ip || "N/A")}   Region: ${c.bold(trace.loc || "N/A")} (${regBadge})   Edge PoP: ${c.bold(trace.colo || "N/A")}`
      );
      console.log(
        `      WARP: ${trace.warp || "N/A"}   TLS: ${trace.tls || "N/A"}   HTTP: ${trace.http || "N/A"}   Latency: ${trace.latencyMs ?? "N/A"}ms`
      );
      console.log(`      Note: ${regionCheck.summary}`);
    } else {
      console.log(`      ${c.red("Unavailable")} — Could not fetch https://chatgpt.com/cdn-cgi/trace`);
    }
    console.log("");

    // Check 2: Public IP / ASN / Exit Consistency
    console.log(c.bold("  [2] Public IP / ASN / Datacenter Heuristics"));
    if (publicIp && publicIp.ip) {
      const riskBadge =
        ipRisk.type === "datacenter"
          ? c.red("DATACENTER / SHARED VPN RISK")
          : ipRisk.type === "residential_isp"
            ? c.green("RESIDENTIAL / ISP-LIKE")
            : c.yellow("UNKNOWN");
      console.log(
        `      Public IP: ${c.bold(publicIp.ip)} (${publicIp.countryCode || "?"}${publicIp.city ? `, ${publicIp.city}` : ""})  via ${publicIp.provider}`
      );
      console.log(
        `      ASN / Org: ${c.bold(publicIp.asn || "N/A")} — ${publicIp.org || publicIp.isp || "N/A"}  [${riskBadge}]`
      );
      console.log(`      Note:      ${ipRisk.summary}`);
    } else {
      console.log(`      ${c.yellow("Skipped / Unavailable")} — ${publicIp?.error || "Public IP API unreachable"}`);
    }
    if (exitConsistency) {
      const ecBadge =
        exitConsistency.status === "consistent"
          ? c.green("CONSISTENT")
          : exitConsistency.status === "ipv6_preferred_consistent"
            ? c.cyan("IPV6 CONSISTENT")
            : exitConsistency.status === "mismatch"
              ? c.red("SPLIT-TUNNEL MISMATCH")
              : c.yellow("UNKNOWN");
      console.log(
        `      IPv4/IPv6: [${ecBadge}] IPv4=${exitConsistency.ipv4 || "N/A"} | IPv6=${exitConsistency.ipv6 || "N/A"}`
      );
    }
    console.log("");

    // Check 3: Endpoint Matrix
    console.log(c.bold("  [3] Core AI Endpoint Reachability & Latency"));
    for (const ep of endpoints) {
      const tag =
        ep.state === "ok"
          ? c.green(" OK ")
          : ep.state === "slow"
            ? c.yellow("SLOW")
            : ep.state === "blocked"
              ? c.red("BLCK")
              : c.red("FAIL");
      const detail = ep.reachable ? `HTTP ${ep.status} (${ep.latencyMs}ms)` : `${ep.error || "Unreachable"} (${ep.latencyMs}ms)`;
      console.log(`      [${tag}] ${ep.label.padEnd(30, " ")} ${detail}`);
    }
    console.log("");
  }

  // Check 4: PoW Difficulty Interpreter
  console.log(c.bold("  [4] Sentinel PoW Difficulty Interpreter"));
  if (powCheck) {
    const powColor =
      powCheck.severity === "clean"
        ? c.green
        : powCheck.severity === "mild"
          ? c.yellow
          : c.red;
    console.log(
      `      Input: ${c.bold(powCheck.raw)} -> Normalized: ${c.bold(powCheck.normalizedHex || "N/A")}   Tier: ${powColor(c.bold(powCheck.tier))}`
    );
    console.log(`      Note:  ${powCheck.summary}`);
  } else {
    console.log(
      `      ${c.dim("Not provided. Pass --pow <hex> (e.g. --pow 000002) using proofofwork.difficulty from DevTools.")}`
    );
  }
  console.log("");

  // Deductions
  if (health.deductions.length > 0) {
    console.log(c.bold("  [5] Score Deductions"));
    for (const d of health.deductions) {
      console.log(`      ${c.red(`-${String(d.points).padStart(2, " ")}`)}  ${d.reason}`);
    }
    console.log("");
  }

  // Actionable Checklist
  console.log(c.bold("  [6] Actionable Fix Checklist"));
  health.fixes.forEach((fix, idx) => {
    console.log(`      ${idx + 1}. ${fix}`);
  });
  console.log("");
  console.log(c.dim("  Online PoW & 6-Dimension Web Checkers: https://payforgpt.com/tools/jiangzhi-check"));
  console.log("");
}

async function main() {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
      printHelp();
      process.exit(0);
    }
    if (args.version) {
      console.log(VERSION);
      process.exit(0);
    }

    const c = makeColorizer(args.noColor);

    if (args.vatCalc) {
      const vat = calculateVatNetCost({
        seats: args.seats,
        unitPrice: args.unitPrice,
        taxRate: args.taxRate,
        normalUnitPrice: args.normalUnitPrice,
      });
      if (args.json) {
        console.log(JSON.stringify({ version: VERSION, mode: "vat-calc", vat }, null, 2));
      } else {
        renderVatDashboard(vat, c);
      }
      process.exit(0);
    }

    const report = await runDiagnostics({
      timeoutMs: args.timeoutMs,
      pow: args.pow,
      offline: args.offline,
    });

    if (args.json) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      renderDashboard(report, c);
    }

    if (report.powCheck && !report.powCheck.valid) {
      process.exit(2);
    }
    process.exit(0);
  } catch (err) {
    console.error(`Error: ${err.message || err}`);
    process.exit(1);
  }
}

main();
