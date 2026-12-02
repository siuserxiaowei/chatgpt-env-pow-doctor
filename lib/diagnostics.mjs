/**
 * chatgpt-env-pow-doctor — Core diagnostic engine (zero external dependencies)
 * Works on Node.js >= 18 using built-in global fetch, AbortController, and node:https fallback.
 */

import https from "node:https";

export const VERSION = "1.0.0";

export const UNSUPPORTED_REGIONS = new Set([
  "CN", // China Mainland
  "HK", // Hong Kong
  "MO", // Macau
  "RU", // Russia
  "BY", // Belarus
  "IR", // Iran
  "KP", // North Korea
  "SY", // Syria
  "CU", // Cuba
  "AF", // Afghanistan
  "VE", // Venezuela
  "SD", // Sudan
  "SS", // South Sudan
  "LY", // Libya
  "YE", // Yemen
  "SO", // Somalia
  "ER", // Eritrea
  "MM", // Myanmar
  "CF", // Central African Republic
  "CD", // DR Congo
  "ZW", // Zimbabwe
]);

export const SUPPORTED_REGIONS = new Set([
  "US", "JP", "SG", "TW", "GB", "CA", "DE", "FR", "AU", "NZ", "KR",
  "NL", "SE", "CH", "NO", "DK", "FI", "IE", "IT", "ES", "PT", "BE",
  "AT", "PL", "CZ", "IL", "AE", "IN", "MY", "TH", "VN", "PH", "ID",
  "BR", "MX", "AR", "CL", "CO", "ZA", "TR", "UA", "RO", "HU", "GR",
  "SK", "BG", "HR", "SI", "EE", "LV", "LT", "LU", "IS", "MT", "CY",
]);

export const RISKY_EDGE_COLOS = new Set([
  "HKG", "MFM", "PEK", "PVG", "SHA", "CAN", "SZX", "CTU", "TSN",
  "CKG", "HGH", "XIY", "WUH", "NKG", "CGO", "DLC", "SHE", "TAO",
  "XMN", "FOC", "CSX", "KMG", "DME", "LED", "SVO", "MSQ",
]);

export const DATACENTER_KEYWORDS = [
  "digitalocean",
  "vultr",
  "choopa",
  "linode",
  "akamai connected cloud",
  "ovh",
  "hetzner",
  "amazon",
  "aws",
  "google cloud",
  "google llc",
  "microsoft corporation",
  "microsoft azure",
  "alibaba",
  "aliyun",
  "tencent",
  "huawei cloud",
  "oracle",
  "contabo",
  "scaleway",
  "upcloud",
  "kamatera",
  "racknerd",
  "bandwagon",
  "it7",
  "dmit",
  "m247",
  "datacamp",
  "cdn77",
  "zenlayer",
  "sharktech",
  "quadranet",
  "leaseweb",
  "psychz",
  "clouvider",
  "buyvm",
  "frantech",
  "hostinger",
  "hostpapa",
  "cloudflare",
  "fastly",
  "colocrossing",
  "serverius",
  "dedipath",
  "hostwinds",
  "ionos",
  "interserver",
  "netcup",
  "gcore",
  "xtom",
  "misaka",
];

export const CORE_ENDPOINTS = [
  { id: "chatgpt_trace", label: "ChatGPT Edge (cdn-cgi/trace)", url: "https://chatgpt.com/cdn-cgi/trace" },
  { id: "openai_api", label: "OpenAI API", url: "https://api.openai.com" },
  { id: "openai_auth", label: "OpenAI Auth", url: "https://auth.openai.com" },
  { id: "gemini_web", label: "Google Gemini", url: "https://gemini.google.com" },
];

/**
 * Parse Cloudflare /cdn-cgi/trace key=value response text.
 * @param {string} text
 * @returns {Record<string, string>}
 */
export function parseCloudflareTrace(text) {
  const result = {};
  if (typeof text !== "string" || !text.trim()) {
    return result;
  }
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const value = line.slice(eqIndex + 1).trim();
    if (key) {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Classify exit country code and Cloudflare edge colo against OpenAI availability.
 * @param {string | undefined} countryCode
 * @param {string | undefined} colo
 */
export function classifyRegion(countryCode, colo) {
  const code = (countryCode || "").trim().toUpperCase();
  const edgeColo = (colo || "").trim().toUpperCase();
  const coloWarning = Boolean(edgeColo && RISKY_EDGE_COLOS.has(edgeColo));

  if (!code) {
    return {
      code: "UNKNOWN",
      colo: edgeColo || "UNKNOWN",
      status: "unknown",
      coloWarning,
      summary: "Could not determine exit region from Cloudflare edge trace.",
    };
  }

  if (UNSUPPORTED_REGIONS.has(code)) {
    return {
      code,
      colo: edgeColo || "UNKNOWN",
      status: "unsupported",
      coloWarning: true,
      summary: `Region ${code} is on OpenAI's unsupported/restricted list (high block & checkout-failure risk).`,
    };
  }

  if (SUPPORTED_REGIONS.has(code)) {
    const summary = coloWarning
      ? `Region ${code} is supported, but Cloudflare routed via sensitive edge PoP ${edgeColo}; check proxy split-routing.`
      : `Region ${code} is supported by OpenAI / ChatGPT (edge PoP: ${edgeColo || "N/A"}).`;
    return {
      code,
      colo: edgeColo || "UNKNOWN",
      status: "supported",
      coloWarning,
      summary,
    };
  }

  return {
    code,
    colo: edgeColo || "UNKNOWN",
    status: "unknown",
    coloWarning,
    summary: `Region ${code} is not in the built-in common allow/block table; verify against OpenAI's supported countries list.`,
  };
}

/**
 * Heuristic classification of ASN / Org / ISP to spot noisy datacenter / VPN exit IPs.
 * @param {{ asn?: string, org?: string, isp?: string, hosting?: boolean, proxy?: boolean }} info
 */
export function classifyAsnRisk(info = {}) {
  const asn = String(info.asn || "").trim();
  const org = String(info.org || "").trim();
  const isp = String(info.isp || "").trim();
  const combined = `${asn} ${org} ${isp}`.toLowerCase().trim();

  if (!combined && info.hosting === undefined && info.proxy === undefined) {
    return {
      type: "unknown",
      matchedKeyword: null,
      riskLevel: "unknown",
      summary: "Public ASN / ISP metadata unavailable.",
    };
  }

  let matchedKeyword = null;
  for (const kw of DATACENTER_KEYWORDS) {
    if (combined.includes(kw)) {
      matchedKeyword = kw;
      break;
    }
  }

  if (matchedKeyword || info.hosting === true || info.proxy === true) {
    const label = matchedKeyword
      ? `matched datacenter/cloud keyword "${matchedKeyword}"`
      : "flagged as hosting/proxy IP";
    return {
      type: "datacenter",
      matchedKeyword,
      riskLevel: "high",
      summary: `Likely datacenter / shared VPN IP (${label}). Shared cloud ASNs frequently trigger stricter Sentinel PoW & silent model downgrade.`,
    };
  }

  return {
    type: "residential_isp",
    matchedKeyword: null,
    riskLevel: "low",
    summary: `No common datacenter/VPS keywords detected (${org || isp || asn}). Appears closer to a residential or standard ISP network.`,
  };
}

/**
 * Interpret OpenAI Sentinel Proof-of-Work hex difficulty string.
 * Lower hex target => harder hash puzzle => higher risk / degradation likelihood.
 * @param {string} hexInput
 */
export function interpretPowDifficulty(hexInput) {
  const raw = String(hexInput ?? "").trim();
  const cleaned = raw.replace(/^0x/i, "").toLowerCase();

  if (!cleaned || !/^[0-9a-f]+$/.test(cleaned)) {
    return {
      valid: false,
      raw,
      normalizedHex: null,
      numericValue: null,
      tier: "Invalid",
      severity: "invalid",
      relativeWorkMultiplier: null,
      summary: `Invalid PoW difficulty "${raw}". Expected hexadecimal string such as 000032, 000008, 000002, or 000000.`,
      fixes: [
        "Copy the exact `proofofwork.difficulty` hex string from Chrome DevTools -> Network -> `sentinel/chat-requirements`.",
      ],
    };
  }

  // Sentinel compares hex prefix lexicographically: normalize to 6 hex chars (pad/slice right).
  const normalizedHex = cleaned.length >= 6 ? cleaned.slice(0, 6) : cleaned.padEnd(6, "0");
  const numericValue = parseInt(normalizedHex, 16);
  const baseline = 0x000032; // 50 (typical clean baseline)
  const relativeWorkMultiplier =
    numericValue <= 0
      ? 100
      : Number(Math.max(0.1, baseline / numericValue).toFixed(1));

  if (numericValue >= 0x000032) {
    return {
      valid: true,
      raw,
      normalizedHex,
      numericValue,
      tier: "Clean",
      severity: "clean",
      relativeWorkMultiplier,
      summary: `Difficulty ${normalizedHex} (decimal ${numericValue}) indicates a clean, low-scrutiny session with normal model routing.`,
      fixes: [
        "Keep your current clean residential/ISP route and avoid frequent mid-session IP switching.",
      ],
    };
  }

  if (numericValue >= 0x000008) {
    return {
      valid: true,
      raw,
      normalizedHex,
      numericValue,
      tier: "Mild Scrutiny",
      severity: "mild",
      relativeWorkMultiplier,
      summary: `Difficulty ${normalizedHex} (decimal ${numericValue}, ~${relativeWorkMultiplier}x harder than 000032) signals mild IP/session scrutiny.`,
      fixes: [
        "Prefer a cleaner residential or less-crowded ISP exit node in a supported region (US / JP / SG / TW).",
        "Avoid sharing the same proxy exit with heavy automation traffic or switching countries rapidly.",
        "Align browser timezone and Accept-Language if you notice intermittent tool/search drops.",
      ],
    };
  }

  if (numericValue >= 0x000002) {
    return {
      valid: true,
      raw,
      normalizedHex,
      numericValue,
      tier: "High PoW Degradation Risk",
      severity: "high",
      relativeWorkMultiplier,
      summary: `Difficulty ${normalizedHex} (decimal ${numericValue}, ~${relativeWorkMultiplier}x harder than 000032) is strongly associated with ChatGPT degradation ("降智"), missing tools/browsing, or weaker fallback responses.`,
      fixes: [
        "Switch away from noisy datacenter VPS / shared VPN IPs (e.g., DigitalOcean, Vultr, Hetzner, AWS, OVH) to a cleaner residential/ISP exit.",
        "Disable IPv6 or route both IPv4 & IPv6 through the exact same supported region so Cloudflare sees a consistent exit.",
        "Sign out, clear chatgpt.com site data, reconnect on the clean IP, and verify PoW returns to >= 000032.",
      ],
    };
  }

  return {
    valid: true,
    raw,
    normalizedHex,
    numericValue,
    tier: "Severe Risk",
    severity: "severe",
    relativeWorkMultiplier,
    summary: `Difficulty ${normalizedHex} (decimal ${numericValue}) indicates extreme Sentinel risk scoring — high likelihood of severe degradation, Cloudflare challenge loops, or session blocks.`,
    fixes: [
      "Immediately stop using the current exit node / shared airport IP; switch to a clean dedicated or residential ISP exit in US / JP / SG / TW.",
      "Turn off browser automation flags, aggressive fingerprint spoofers, or split-tunnel WARP chains.",
      "Test in a clean browser profile after changing IP and re-check `sentinel/chat-requirements` before resuming heavy Codex/ChatGPT work.",
    ],
  };
}

/**
 * Detect IP version (4, 6, or null).
 * @param {string | null | undefined} ip
 */
export function detectIpVersion(ip) {
  if (!ip || typeof ip !== "string") return null;
  const trimmed = ip.trim();
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(trimmed)) return 4;
  if (trimmed.includes(":")) return 6;
  return null;
}

/**
 * Check consistency between Cloudflare trace IP and public IPv4 / IPv6 exits.
 * @param {{ traceIp?: string | null, ipv4?: string | null, ipv6?: string | null }} params
 */
export function checkIpExitConsistency({ traceIp, ipv4, ipv6 } = {}) {
  const cleanTrace = traceIp ? String(traceIp).trim() : null;
  const cleanV4 = ipv4 ? String(ipv4).trim() : null;
  const cleanV6 = ipv6 ? String(ipv6).trim() : null;
  const traceIpVersion = detectIpVersion(cleanTrace);

  if (!cleanTrace || (!cleanV4 && !cleanV6)) {
    return {
      status: "unknown",
      traceIpVersion,
      traceIp: cleanTrace,
      ipv4: cleanV4,
      ipv6: cleanV6,
      summary: "Insufficient IP probe data to verify IPv4/IPv6 exit consistency.",
    };
  }

  if (traceIpVersion === 4 && cleanV4 && cleanTrace === cleanV4) {
    return {
      status: "consistent",
      traceIpVersion: 4,
      traceIp: cleanTrace,
      ipv4: cleanV4,
      ipv6: cleanV6,
      summary: `Consistent IPv4 exit (${cleanTrace}) across ChatGPT Cloudflare edge and public IP probe.`,
    };
  }

  if (traceIpVersion === 6 && cleanV6 && cleanTrace.toLowerCase() === cleanV6.toLowerCase()) {
    return {
      status: "ipv6_preferred_consistent",
      traceIpVersion: 6,
      traceIp: cleanTrace,
      ipv4: cleanV4,
      ipv6: cleanV6,
      summary: `Consistent IPv6 exit (${cleanTrace}). Note: if your IPv4 proxy and IPv6 route exit in different countries, consider routing IPv6 via the same proxy or preferring IPv4.`,
    };
  }

  if (traceIpVersion === 6 && !cleanV6 && cleanV4) {
    return {
      status: "mismatch",
      traceIpVersion: 6,
      traceIp: cleanTrace,
      ipv4: cleanV4,
      ipv6: cleanV6,
      summary: `Split-tunnel warning: ChatGPT reached via IPv6 (${cleanTrace}) while general IPv4 exited via ${cleanV4}. Mixed IPv4/IPv6 paths often cause region mismatch & PoW spikes.`,
    };
  }

  return {
    status: "mismatch",
    traceIpVersion,
    traceIp: cleanTrace,
    ipv4: cleanV4,
    ipv6: cleanV6,
    summary: `Exit IP mismatch: ChatGPT Cloudflare trace saw ${cleanTrace} while public probe saw IPv4=${cleanV4 || "N/A"} / IPv6=${cleanV6 || "N/A"}. Check rule-based proxy split-routing.`,
  };
}

/**
 * Enterprise VAT Net-Cost Estimator for Chinese teams comparing 0-markup general invoice
 * vs 6% VAT special invoice input-tax deduction (一般纳税人进项抵扣).
 * @param {{ seats?: number, unitPrice?: number, taxRate?: number, normalUnitPrice?: number | null }} opts
 */
export function calculateVatNetCost({
  seats = 5,
  unitPrice = 1520,
  taxRate = 0.06,
  normalUnitPrice = null,
} = {}) {
  const safeSeats = Number(seats);
  const safeUnitPrice = Number(unitPrice);
  const safeTaxRate = Number(taxRate);

  if (!Number.isFinite(safeSeats) || safeSeats <= 0) {
    throw new Error("seats must be a positive number");
  }
  if (!Number.isFinite(safeUnitPrice) || safeUnitPrice <= 0) {
    throw new Error("unitPrice must be a positive number");
  }
  if (!Number.isFinite(safeTaxRate) || safeTaxRate < 0 || safeTaxRate >= 1) {
    throw new Error("taxRate must be between 0 and 1 (e.g., 0.06 for 6%)");
  }

  const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

  const grossTotal = round2(safeSeats * safeUnitPrice);
  const netExTaxTotal = round2(grossTotal / (1 + safeTaxRate));
  const deductibleVatTotal = round2(grossTotal - netExTaxTotal);
  const effectiveUnitNetCost = round2(safeUnitPrice / (1 + safeTaxRate));
  const vatPerSeat = round2(safeUnitPrice - effectiveUnitNetCost);

  let normalComparison = null;
  if (normalUnitPrice !== null && normalUnitPrice !== undefined && Number.isFinite(Number(normalUnitPrice)) && Number(normalUnitPrice) > 0) {
    const safeNormalUnit = Number(normalUnitPrice);
    const normalGrossTotal = round2(safeSeats * safeNormalUnit);
    const netSavingsWithSpecialVat = round2(normalGrossTotal - netExTaxTotal);
    normalComparison = {
      normalUnitPrice: round2(safeNormalUnit),
      normalGrossTotal,
      netSavingsWithSpecialVat,
      recommendation:
        netSavingsWithSpecialVat > 0
          ? `For a general VAT taxpayer (一般纳税人), the ${(safeTaxRate * 100).toFixed(0)}% special VAT invoice saves ¥${netSavingsWithSpecialVat.toFixed(2)} in net after-tax cost compared with the normal-invoice quote.`
          : `Normal invoice has a lower net cost by ¥${Math.abs(netSavingsWithSpecialVat).toFixed(2)} (or if your entity is a small-scale taxpayer / university that cannot credit input VAT).`,
    };
  }

  return {
    seats: safeSeats,
    unitPrice: round2(safeUnitPrice),
    taxRate: safeTaxRate,
    taxRatePercent: `${(safeTaxRate * 100).toFixed(0)}%`,
    grossTotal,
    deductibleVatTotal,
    netExTaxTotal,
    effectiveUnitNetCost,
    vatPerSeat,
    normalComparison,
    referenceNote:
      "Verified B2B reference tier: ChatGPT 20x 满 5 套起 ¥1,520/套含 6% 专票 (for eligible corporate / team procurement).",
    disclaimer:
      "Actual input-VAT credit eligibility depends on your organization's taxpayer status (一般纳税人 vs 小规模纳税人/高校科研单位) and internal finance rules.",
  };
}

/**
 * Compute overall 0–100 environment health score and actionable fix checklist.
 */
export function computeHealthScore({
  regionCheck = null,
  trace = null,
  ipRisk = null,
  exitConsistency = null,
  endpoints = [],
  powCheck = null,
} = {}) {
  let score = 100;
  const deductions = [];
  const fixes = [];

  const addDeduction = (points, reason) => {
    score -= points;
    deductions.push({ points, reason });
  };
  const addFix = (fix) => {
    if (fix && !fixes.includes(fix)) fixes.push(fix);
  };

  // 1. Region & Edge PoP
  if (regionCheck) {
    if (regionCheck.status === "unsupported") {
      addDeduction(45, `Unsupported OpenAI region (${regionCheck.code})`);
      addFix(`Switch your exit route out of ${regionCheck.code} to a supported region such as US, JP, SG, or TW.`);
      if (regionCheck.code === "HK" || regionCheck.code === "MO") {
        addFix("Hong Kong / Macau IPs and cards are unsupported by OpenAI; use a non-HK/MO supported exit for ChatGPT/Codex and verify billing compatibility.");
      }
    } else if (regionCheck.status === "unknown") {
      addDeduction(10, `Exit region could not be verified (${regionCheck.code})`);
      addFix("Verify your Cloudflare edge trace at https://chatgpt.com/cdn-cgi/trace to confirm exit country.");
    } else if (regionCheck.coloWarning) {
      addDeduction(10, `Sensitive Cloudflare edge PoP (${regionCheck.colo})`);
      addFix(`Cloudflare routed through ${regionCheck.colo}; ensure chatgpt.com and auth.openai.com bypass local/HK PoPs cleanly.`);
    }
  }

  // Cloudflare WARP flag
  if (trace && trace.warp && trace.warp.toLowerCase() !== "off") {
    addDeduction(10, `Cloudflare WARP active (${trace.warp})`);
    addFix("Cloudflare WARP shared exits frequently increase Sentinel PoW difficulty; prefer a clean residential/ISP route.");
  }

  // 2. ASN / Datacenter Risk
  if (ipRisk && ipRisk.type === "datacenter") {
    addDeduction(20, `Datacenter / cloud ASN detected (${ipRisk.matchedKeyword || "hosting/proxy"})`);
    addFix("Move ChatGPT/Codex traffic off noisy cloud/VPS ASNs onto a cleaner residential or low-contention ISP IP.");
  }

  // 3. IPv4 / IPv6 exit consistency
  if (exitConsistency && exitConsistency.status === "mismatch") {
    addDeduction(15, "IPv4 / IPv6 or proxy split-tunnel exit mismatch");
    addFix("Ensure IPv4 and IPv6 for chatgpt.com / openai.com exit from the same region, or disable IPv6 leakage on the proxy tunnel.");
  }

  // 4. Core AI Endpoints
  if (Array.isArray(endpoints) && endpoints.length > 0) {
    let endpointPenalty = 0;
    let slowCount = 0;
    for (const ep of endpoints) {
      if (!ep.reachable) {
        endpointPenalty += 10;
        addFix(`Check DNS/TLS/proxy rules for ${ep.url} (${ep.error || `HTTP ${ep.status}`}).`);
      } else if (ep.status === 403 || ep.status === 451) {
        endpointPenalty += 8;
        addFix(`${ep.label} returned HTTP ${ep.status}; this often indicates regional geo-blocking or WAF challenge.`);
      } else if (typeof ep.latencyMs === "number" && ep.latencyMs > 1500) {
        slowCount += 1;
      }
    }
    if (endpointPenalty > 0) {
      addDeduction(Math.min(30, endpointPenalty), "One or more core AI endpoints unreachable or blocked");
    }
    if (slowCount >= 2) {
      addDeduction(5, "High latency (>1500ms) across multiple AI endpoints");
      addFix("Consider switching to a lower-latency nearby supported region (e.g., JP / SG / TW / US West).");
    }
  }

  // 5. Sentinel PoW difficulty (if provided)
  if (powCheck && powCheck.valid) {
    if (powCheck.severity === "severe") {
      addDeduction(35, `Severe Sentinel PoW difficulty (${powCheck.normalizedHex})`);
    } else if (powCheck.severity === "high") {
      addDeduction(25, `High PoW degradation risk (${powCheck.normalizedHex})`);
    } else if (powCheck.severity === "mild") {
      addDeduction(10, `Mild Sentinel PoW scrutiny (${powCheck.normalizedHex})`);
    }
    for (const f of powCheck.fixes || []) {
      if (powCheck.severity !== "clean") addFix(f);
    }
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  let grade = "F";
  let status = "Critical";
  if (finalScore >= 85) {
    grade = "A";
    status = "Healthy";
  } else if (finalScore >= 70) {
    grade = "B";
    status = "Good (Minor Risks)";
  } else if (finalScore >= 50) {
    grade = "C";
    status = "Degradation Risk";
  } else if (finalScore >= 30) {
    grade = "D";
    status = "High Risk";
  }

  if (fixes.length === 0) {
    fixes.push("Environment looks healthy. Keep exit IP stable and avoid switching regions mid-session.");
  }

  return {
    score: finalScore,
    grade,
    status,
    deductions,
    fixes,
  };
}

/**
 * Fallback HTTPS probe with 64KB maxHeaderSize for endpoints with huge CSP headers (e.g. gemini.google.com).
 */
function httpsLargeHeaderProbe(url, timeoutMs, method = "HEAD") {
  return new Promise((resolve) => {
    const start = Date.now();
    let settled = false;
    const done = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    try {
      const req = https.request(
        url,
        {
          method,
          timeout: timeoutMs,
          maxHeaderSize: 65536,
          headers: {
            "User-Agent": `chatgpt-env-pow-doctor/${VERSION}`,
            Accept: "*/*",
          },
        },
        (res) => {
          const latencyMs = Date.now() - start;
          res.resume();
          done({ ok: true, status: res.statusCode ?? null, latencyMs, body: "", error: null });
        }
      );
      req.on("timeout", () => {
        req.destroy(new Error(`Timeout after ${timeoutMs}ms`));
      });
      req.on("error", (err) => {
        done({
          ok: false,
          status: null,
          latencyMs: Date.now() - start,
          body: "",
          error: err?.code || err?.message || "HTTPS error",
        });
      });
      req.end();
    } catch (err) {
      done({
        ok: false,
        status: null,
        latencyMs: Date.now() - start,
        body: "",
        error: err?.message || "HTTPS error",
      });
    }
  });
}

/**
 * Timed fetch helper with AbortController.
 */
async function timedFetch(url, timeoutMs, fetchImpl = globalThis.fetch, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = Date.now();
  try {
    const res = await fetchImpl(url, {
      method: options.method || "GET",
      redirect: options.redirect || "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": `chatgpt-env-pow-doctor/${VERSION}`,
        Accept: "*/*",
        ...(options.headers || {}),
      },
    });
    const latencyMs = Date.now() - start;
    let body = "";
    if (options.readBody !== false) {
      try {
        body = await res.text();
      } catch {
        body = "";
      }
    }
    return { ok: true, status: res.status, latencyMs, body, error: null };
  } catch (err) {
    const code = err?.cause?.code || err?.code || "";
    if (
      code === "UND_ERR_HEADERS_OVERFLOW" &&
      fetchImpl === globalThis.fetch &&
      url.startsWith("https://") &&
      options.readBody === false
    ) {
      clearTimeout(timer);
      return httpsLargeHeaderProbe(url, timeoutMs, options.method || "HEAD");
    }
    const latencyMs = Date.now() - start;
    const isAbort = err && (err.name === "AbortError" || String(err).includes("aborted"));
    return {
      ok: false,
      status: null,
      latencyMs,
      body: "",
      error: isAbort ? `Timeout after ${timeoutMs}ms` : (code || err?.message || "Network error"),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Probe public IP / ASN metadata via ipwho.is with clean fallback to ipapi.co.
 */
async function probePublicIpMeta(timeoutMs, fetchImpl = globalThis.fetch) {
  // Primary: ipwho.is
  const primary = await timedFetch("https://ipwho.is/", timeoutMs, fetchImpl, {
    headers: { Accept: "application/json" },
  });
  if (primary.ok && primary.status === 200 && primary.body) {
    try {
      const data = JSON.parse(primary.body);
      if (data && data.success !== false && data.ip) {
        return {
          provider: "ipwho.is",
          ip: data.ip,
          countryCode: data.country_code || null,
          country: data.country || null,
          city: data.city || null,
          asn: data.connection?.asn ? `AS${data.connection.asn}` : null,
          org: data.connection?.org || null,
          isp: data.connection?.isp || null,
          hosting: undefined,
          proxy: undefined,
          latencyMs: primary.latencyMs,
          error: null,
        };
      }
    } catch {
      // Fall through to secondary provider
    }
  }

  // Fallback: ipapi.co
  const fallback = await timedFetch("https://ipapi.co/json/", timeoutMs, fetchImpl, {
    headers: { Accept: "application/json" },
  });
  if (fallback.ok && fallback.status === 200 && fallback.body) {
    try {
      const data = JSON.parse(fallback.body);
      if (data && !data.error && data.ip) {
        return {
          provider: "ipapi.co",
          ip: data.ip,
          countryCode: data.country_code || null,
          country: data.country_name || null,
          city: data.city || null,
          asn: data.asn || null,
          org: data.org || null,
          isp: data.org || null,
          hosting: undefined,
          proxy: undefined,
          latencyMs: fallback.latencyMs,
          error: null,
        };
      }
    } catch {
      // Fall through to unavailable
    }
  }

  return {
    provider: null,
    ip: null,
    countryCode: null,
    country: null,
    city: null,
    asn: null,
    org: null,
    isp: null,
    hosting: undefined,
    proxy: undefined,
    latencyMs: null,
    error: primary.error || fallback.error || "IP metadata lookup unavailable",
  };
}

/**
 * Probe IPv4 and IPv6 public addresses concurrently with short graceful timeouts.
 */
async function probeIpVersions(timeoutMs, fetchImpl = globalThis.fetch) {
  const shortTimeout = Math.min(timeoutMs, 3000);
  const [v4Res, v6Res] = await Promise.all([
    timedFetch("https://api.ipify.org?format=json", shortTimeout, fetchImpl, {
      headers: { Accept: "application/json" },
    }),
    timedFetch("https://api6.ipify.org?format=json", shortTimeout, fetchImpl, {
      headers: { Accept: "application/json" },
    }),
  ]);

  let ipv4 = null;
  let ipv6 = null;
  if (v4Res.ok && v4Res.status === 200) {
    try {
      const parsed = JSON.parse(v4Res.body);
      if (parsed?.ip && detectIpVersion(parsed.ip) === 4) ipv4 = parsed.ip;
    } catch {
      // ignore
    }
  }
  if (v6Res.ok && v6Res.status === 200) {
    try {
      const parsed = JSON.parse(v6Res.body);
      if (parsed?.ip && detectIpVersion(parsed.ip) === 6) ipv6 = parsed.ip;
    } catch {
      // ignore
    }
  }
  return { ipv4, ipv6 };
}

/**
 * Run the full diagnostic suite.
 * @param {{ timeoutMs?: number, pow?: string | null, offline?: boolean, fetchImpl?: typeof fetch }} options
 */
export async function runDiagnostics({
  timeoutMs = 5000,
  pow = null,
  offline = false,
  fetchImpl = globalThis.fetch,
} = {}) {
  const timestamp = new Date().toISOString();
  const powCheck = pow !== null && pow !== undefined && String(pow).trim() !== ""
    ? interpretPowDifficulty(pow)
    : null;

  if (offline) {
    const health = computeHealthScore({ powCheck });
    return {
      version: VERSION,
      timestamp,
      mode: "offline",
      trace: null,
      regionCheck: null,
      publicIp: null,
      ipRisk: null,
      exitConsistency: null,
      endpoints: [],
      powCheck,
      health,
    };
  }

  // Run endpoint probes, public IP meta, and IPv4/IPv6 checks concurrently
  const [endpointResults, publicIp, ipVersions] = await Promise.all([
    Promise.all(
      CORE_ENDPOINTS.map(async (ep) => {
        const isTrace = ep.id === "chatgpt_trace";
        const res = await timedFetch(ep.url, timeoutMs, fetchImpl, {
          method: isTrace ? "GET" : "HEAD",
          redirect: isTrace ? "follow" : "manual",
          readBody: isTrace,
        });
        const reachable = res.ok && res.status !== null && res.status < 500;
        let state = "ok";
        if (!reachable) state = "error";
        else if (res.status === 403 || res.status === 451) state = "blocked";
        else if (res.latencyMs > 1500) state = "slow";
        return {
          id: ep.id,
          label: ep.label,
          url: ep.url,
          reachable,
          status: res.status,
          latencyMs: res.latencyMs,
          state,
          error: res.error,
          _rawBody: ep.id === "chatgpt_trace" ? res.body : undefined,
        };
      })
    ),
    probePublicIpMeta(timeoutMs, fetchImpl),
    probeIpVersions(timeoutMs, fetchImpl),
  ]);

  const traceProbe = endpointResults.find((e) => e.id === "chatgpt_trace");
  const trace = traceProbe && traceProbe.reachable && traceProbe._rawBody
    ? parseCloudflareTrace(traceProbe._rawBody)
    : null;

  // Strip internal _rawBody before returning
  const endpoints = endpointResults.map(({ _rawBody, ...rest }) => rest);

  const regionCheck = trace
    ? classifyRegion(trace.loc, trace.colo)
    : publicIp.countryCode
      ? classifyRegion(publicIp.countryCode, undefined)
      : classifyRegion(undefined, undefined);

  const ipRisk = classifyAsnRisk({
    asn: publicIp.asn,
    org: publicIp.org,
    isp: publicIp.isp,
    hosting: publicIp.hosting,
    proxy: publicIp.proxy,
  });

  const ipv4 = ipVersions.ipv4 || (detectIpVersion(publicIp.ip) === 4 ? publicIp.ip : null);
  const ipv6 = ipVersions.ipv6 || (detectIpVersion(publicIp.ip) === 6 ? publicIp.ip : null);
  const exitConsistency = checkIpExitConsistency({
    traceIp: trace?.ip || null,
    ipv4,
    ipv6,
  });

  const health = computeHealthScore({
    regionCheck,
    trace,
    ipRisk,
    exitConsistency,
    endpoints,
    powCheck,
  });

  return {
    version: VERSION,
    timestamp,
    mode: "live",
    trace: trace
      ? {
          ip: trace.ip || null,
          loc: trace.loc || null,
          colo: trace.colo || null,
          warp: trace.warp || null,
          tls: trace.tls || null,
          http: trace.http || null,
          latencyMs: traceProbe?.latencyMs ?? null,
        }
      : null,
    regionCheck,
    publicIp,
    ipRisk,
    exitConsistency,
    endpoints,
    powCheck,
    health,
  };
}
