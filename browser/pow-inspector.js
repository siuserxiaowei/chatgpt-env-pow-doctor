/**
 * chatgpt-env-pow-doctor — Read-Only Browser Console Environment & PoW Inspector
 *
 * SECURITY & PRIVACY GUARANTEE:
 * - Strictly READ-ONLY and runs locally inside your browser DevTools Console.
 * - Does NOT read cookies, localStorage, sessionStorage, Authorization headers, or access tokens.
 * - Sends ZERO data to any third-party server (only optionally reads same-origin /cdn-cgi/trace on chatgpt.com).
 *
 * USAGE:
 * 1. Open https://chatgpt.com in Chrome / Edge / Arc / Brave.
 * 2. Press F12 (or Cmd+Option+I on macOS) -> Console tab.
 * 3. Paste this script and press Enter.
 */

(async function chatgptEnvPowInspector() {
  const UNSUPPORTED = new Set([
    "CN", "HK", "MO", "RU", "BY", "IR", "KP", "SY", "CU", "AF", "VE", "SD", "SS"
  ]);
  const RISKY_COLOS = new Set(["HKG", "MFM", "PEK", "PVG", "SHA", "CAN", "SZX"]);

  const host = location.hostname;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Unknown";
  const lang = navigator.language || "Unknown";
  const langs = Array.isArray(navigator.languages) ? navigator.languages.join(", ") : lang;
  const tzOffsetMin = -new Date().getTimezoneOffset();
  const tzOffsetStr = `UTC${tzOffsetMin >= 0 ? "+" : ""}${(tzOffsetMin / 60).toFixed(1)}`;
  const hasWebRTC = typeof window.RTCPeerConnection === "function";
  const webdriverFlag = Boolean(navigator.webdriver);

  console.group("%c[chatgpt-env-pow-doctor] Local Browser Environment Inspector (Read-Only)", "color:#0ea5e9;font-weight:bold;font-size:13px;");

  if (!host.endsWith("chatgpt.com")) {
    console.warn(`Current host is "${host}". For same-origin Cloudflare trace, run this snippet on https://chatgpt.com.`);
  }

  // 1. Same-origin Cloudflare trace (does not touch any auth token or cookie)
  let trace = null;
  if (host.endsWith("chatgpt.com")) {
    try {
      const resp = await fetch("/cdn-cgi/trace", { credentials: "omit", cache: "no-store" });
      if (resp.ok) {
        const text = await resp.text();
        trace = {};
        for (const line of text.split(/\r?\n/)) {
          const idx = line.indexOf("=");
          if (idx > 0) trace[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
        }
      }
    } catch (err) {
      console.warn("Could not fetch same-origin /cdn-cgi/trace:", err && err.message ? err.message : err);
    }
  }

  // 2. Timezone vs Exit Region / Language Friction Heuristics
  const hints = [];
  const loc = trace && trace.loc ? trace.loc.toUpperCase() : null;
  const colo = trace && trace.colo ? trace.colo.toUpperCase() : null;

  if (loc && UNSUPPORTED.has(loc)) {
    hints.push(`CRITICAL: Exit region "${loc}" is unsupported by OpenAI. Switch to US / JP / SG / TW.`);
  }
  if (colo && RISKY_COLOS.has(colo)) {
    hints.push(`WARN: Cloudflare edge PoP is "${colo}". Check proxy split-routing rules for chatgpt.com.`);
  }
  if (trace && trace.warp && trace.warp.toLowerCase() !== "off") {
    hints.push(`WARN: Cloudflare WARP is "${trace.warp}". Shared WARP exits often increase PoW difficulty.`);
  }
  if (loc && !UNSUPPORTED.has(loc) && /^(Asia\/Shanghai|Asia\/Chongqing|Asia\/Hong_Kong|Asia\/Macau)$/i.test(tz)) {
    hints.push(`INFO: Browser timezone (${tz}) differs from proxy exit region (${loc}). Usually fine, but if PoW is strict (<= 000008), check IP cleanliness first.`);
  }
  if (loc && loc === "US" && /^zh/i.test(lang)) {
    hints.push(`INFO: Exit is US while primary browser language is "${lang}" (normal for bilingual users; prioritize clean residential/ISP IP over spoofing).`);
  }
  if (webdriverFlag) {
    hints.push("WARN: navigator.webdriver is true (automation browser detected). Sentinel may enforce harsher PoW.");
  }
  if (hasWebRTC) {
    hints.push("TIP: WebRTC (RTCPeerConnection) is enabled. Ensure your proxy/browser prevents local IP leaks if using split-tunnel VPN.");
  }
  if (hints.length === 0) {
    hints.push("OK: No obvious local browser friction flags detected.");
  }

  // 3. Structured Summary Table
  console.table({
    Hostname: host,
    "Cloudflare Exit IP": (trace && trace.ip) || "N/A",
    "Cloudflare Region (loc)": loc || "N/A",
    "Cloudflare Edge PoP (colo)": colo || "N/A",
    "Cloudflare WARP": (trace && trace.warp) || "N/A",
    "TLS / HTTP": trace ? `${trace.tls || "?"} / ${trace.http || "?"}` : "N/A",
    "Local Timezone": `${tz} (${tzOffsetStr})`,
    "Browser Languages": langs,
    "navigator.webdriver": String(webdriverFlag),
    "WebRTC Enabled": String(hasWebRTC),
    "CPU Cores / Online": `${navigator.hardwareConcurrency || "?"} / ${navigator.onLine}`,
  });

  console.log("%cDiagnostic Hints:", "font-weight:bold;color:#f59e0b;");
  hints.forEach((h, i) => console.log(`  ${i + 1}. ${h}`));

  // 4. How to read Sentinel PoW Difficulty safely in DevTools Network Tab
  console.log("");
  console.log("%cHow to check your Sentinel PoW Difficulty (Zero-Extension Method):", "font-weight:bold;color:#10b981;");
  console.log("  1. Open Chrome DevTools -> Network tab (keep it open).");
  console.log("  2. Filter by:  chat-requirements");
  console.log("  3. Send a message or refresh ChatGPT, then click the latest `sentinel/chat-requirements` request.");
  console.log("  4. Open the Response tab and locate `proofofwork.difficulty`:");
  console.log("       - 000032 or higher  => Clean (normal routing)");
  console.log("       - 000008 .. 000031  => Mild Scrutiny");
  console.log("       - 000002 .. 000007  => High PoW Degradation Risk (降智风险高)");
  console.log("       - 000000 .. 000001  => Severe Risk");
  console.log("  5. Run locally:  npx chatgpt-env-pow-doctor --pow <hex>");
  console.log("     Or check online: https://payforgpt.com/tools/jiangzhi-check?lang=en");
  console.groupEnd();
})();
