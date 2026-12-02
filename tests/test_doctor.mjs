import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

import {
  parseCloudflareTrace,
  classifyRegion,
  classifyAsnRisk,
  interpretPowDifficulty,
  checkIpExitConsistency,
  calculateVatNetCost,
  computeHealthScore,
  runDiagnostics,
} from "../lib/diagnostics.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, "../bin/chatgpt-doctor.mjs");

test("parseCloudflareTrace parses key=value trace output", () => {
  const sample = [
    "fl=21f123",
    "h=chatgpt.com",
    "ip=203.0.113.42",
    "ts=1733130000.123",
    "visit_scheme=https",
    "uag=chatgpt-env-pow-doctor/1.0.0",
    "colo=NRT",
    "http=http/2",
    "loc=JP",
    "tls=TLSv1.3",
    "warp=off",
  ].join("\n");

  const parsed = parseCloudflareTrace(sample);
  assert.equal(parsed.ip, "203.0.113.42");
  assert.equal(parsed.loc, "JP");
  assert.equal(parsed.colo, "NRT");
  assert.equal(parsed.warp, "off");
  assert.equal(parsed.tls, "TLSv1.3");
});

test("classifyRegion distinguishes unsupported vs supported regions and risky edge colos", () => {
  assert.equal(classifyRegion("HK", "HKG").status, "unsupported");
  assert.equal(classifyRegion("CN", "SHA").status, "unsupported");
  assert.equal(classifyRegion("MO", "MFM").status, "unsupported");
  assert.equal(classifyRegion("RU", "DME").status, "unsupported");

  const jp = classifyRegion("JP", "NRT");
  assert.equal(jp.status, "supported");
  assert.equal(jp.coloWarning, false);

  const usViaHkg = classifyRegion("US", "HKG");
  assert.equal(usViaHkg.status, "supported");
  assert.equal(usViaHkg.coloWarning, true);

  assert.equal(classifyRegion("SG", "SIN").status, "supported");
  assert.equal(classifyRegion("TW", "TPE").status, "supported");
});

test("interpretPowDifficulty classifies hex tiers accurately", () => {
  const clean = interpretPowDifficulty("000032");
  assert.equal(clean.valid, true);
  assert.equal(clean.tier, "Clean");
  assert.equal(clean.severity, "clean");
  assert.equal(clean.numericValue, 50);

  const prefixedClean = interpretPowDifficulty("0x00003a");
  assert.equal(prefixedClean.valid, true);
  assert.equal(prefixedClean.tier, "Clean");

  const mild = interpretPowDifficulty("000008");
  assert.equal(mild.valid, true);
  assert.equal(mild.tier, "Mild Scrutiny");
  assert.equal(mild.severity, "mild");

  const high = interpretPowDifficulty("000002");
  assert.equal(high.valid, true);
  assert.equal(high.tier, "High PoW Degradation Risk");
  assert.equal(high.severity, "high");

  const severe = interpretPowDifficulty("000000");
  assert.equal(severe.valid, true);
  assert.equal(severe.tier, "Severe Risk");
  assert.equal(severe.severity, "severe");

  const invalid = interpretPowDifficulty("not-hex!");
  assert.equal(invalid.valid, false);
  assert.equal(invalid.severity, "invalid");
});

test("classifyAsnRisk flags noisy datacenter ASNs and passes residential ISPs", () => {
  const doRisk = classifyAsnRisk({ asn: "AS14061", org: "DigitalOcean, LLC" });
  assert.equal(doRisk.type, "datacenter");
  assert.equal(doRisk.matchedKeyword, "digitalocean");

  const vultrRisk = classifyAsnRisk({ asn: "AS20473", isp: "The Constant Company / Vultr" });
  assert.equal(vultrRisk.type, "datacenter");

  const hetznerRisk = classifyAsnRisk({ asn: "AS24940", org: "Hetzner Online GmbH" });
  assert.equal(hetznerRisk.type, "datacenter");

  const aliRisk = classifyAsnRisk({ asn: "AS45102", org: "Alibaba (US) Technology Co., Ltd." });
  assert.equal(aliRisk.type, "datacenter");

  const resIsp = classifyAsnRisk({ asn: "AS7922", org: "Comcast Cable Communications, LLC" });
  assert.equal(resIsp.type, "residential_isp");
  assert.equal(resIsp.riskLevel, "low");
});

test("checkIpExitConsistency detects consistent exits and split-tunnel mismatches", () => {
  const okV4 = checkIpExitConsistency({ traceIp: "198.51.100.10", ipv4: "198.51.100.10", ipv6: null });
  assert.equal(okV4.status, "consistent");

  const splitMismatch = checkIpExitConsistency({ traceIp: "198.51.100.10", ipv4: "203.0.113.99", ipv6: null });
  assert.equal(splitMismatch.status, "mismatch");

  const v6Split = checkIpExitConsistency({ traceIp: "2001:db8::1", ipv4: "198.51.100.10", ipv6: null });
  assert.equal(v6Split.status, "mismatch");
});

test("calculateVatNetCost computes 6% VAT input-tax deduction accurately", () => {
  const res = calculateVatNetCost({ seats: 5, unitPrice: 1520, taxRate: 0.06 });
  assert.equal(res.grossTotal, 7600);
  assert.equal(res.netExTaxTotal, 7169.81);
  assert.equal(res.deductibleVatTotal, 430.19);
  assert.equal(res.effectiveUnitNetCost, 1433.96);
  assert.equal(res.vatPerSeat, 86.04);

  const cmp = calculateVatNetCost({ seats: 5, unitPrice: 1520, taxRate: 0.06, normalUnitPrice: 1480 });
  assert.equal(cmp.normalComparison.normalGrossTotal, 7400);
  assert.equal(cmp.normalComparison.netSavingsWithSpecialVat, 230.19);
});

test("computeHealthScore penalizes unsupported region + datacenter ASN + severe PoW", () => {
  const cleanScore = computeHealthScore({
    regionCheck: classifyRegion("JP", "NRT"),
    trace: { warp: "off" },
    ipRisk: classifyAsnRisk({ asn: "AS17676", org: "SoftBank BB Corp." }),
    exitConsistency: checkIpExitConsistency({ traceIp: "198.51.100.5", ipv4: "198.51.100.5" }),
    endpoints: [
      { label: "ChatGPT", url: "https://chatgpt.com/cdn-cgi/trace", reachable: true, status: 200, latencyMs: 120 },
    ],
    powCheck: interpretPowDifficulty("000032"),
  });
  assert.equal(cleanScore.score, 100);
  assert.equal(cleanScore.grade, "A");

  const badScore = computeHealthScore({
    regionCheck: classifyRegion("HK", "HKG"),
    trace: { warp: "on" },
    ipRisk: classifyAsnRisk({ asn: "AS14061", org: "DigitalOcean, LLC" }),
    exitConsistency: checkIpExitConsistency({ traceIp: "198.51.100.5", ipv4: "203.0.113.1" }),
    endpoints: [
      { label: "ChatGPT", url: "https://chatgpt.com/cdn-cgi/trace", reachable: true, status: 403, latencyMs: 220 },
    ],
    powCheck: interpretPowDifficulty("000002"),
  });
  assert.equal(badScore.score, 0);
  assert.equal(badScore.grade, "F");
  assert.ok(badScore.fixes.length >= 3);
});

test("runDiagnostics offline mode and CLI --json flags work end-to-end", async () => {
  const offlineReport = await runDiagnostics({ offline: true, pow: "000002" });
  assert.equal(offlineReport.mode, "offline");
  assert.equal(offlineReport.powCheck.tier, "High PoW Degradation Risk");
  assert.equal(offlineReport.health.score, 75);

  const cliOut = execFileSync(process.execPath, [CLI_PATH, "--offline", "--pow", "000002", "--json"], {
    encoding: "utf8",
  });
  const parsed = JSON.parse(cliOut);
  assert.equal(parsed.powCheck.normalizedHex, "000002");

  const vatOut = execFileSync(
    process.execPath,
    [CLI_PATH, "--vat-calc", "--seats", "5", "--unit-price", "1520", "--tax-rate", "0.06", "--json"],
    { encoding: "utf8" }
  );
  const parsedVat = JSON.parse(vatOut);
  assert.equal(parsedVat.vat.grossTotal, 7600);
  assert.equal(parsedVat.vat.netExTaxTotal, 7169.81);
});
