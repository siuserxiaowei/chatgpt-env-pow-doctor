<div align="center">

# chatgpt-env-pow-doctor

**Zero-dependency CLI, Browser Inspector & AI Agent Skill to diagnose ChatGPT / Codex / Gemini PoW degradation ("降智"), IP/ASN datacenter risk, CN/HK/MO region blocks, IPv4/IPv6 split-tunneling & latency.**

<p>
  <a href="https://github.com/siuserxiaowei/chatgpt-env-pow-doctor/actions/workflows/ci.yml">
    <img src="https://github.com/siuserxiaowei/chatgpt-env-pow-doctor/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" />
  </a>
  <img src="https://img.shields.io/badge/Node.js-%3E%3D18-339933?logo=node.js&logoColor=white" alt="Node.js >= 18" />
  <img src="https://img.shields.io/badge/Python-%3E%3D3.9-3776AB?logo=python&logoColor=white" alt="Python >= 3.9" />
  <a href="https://github.com/siuserxiaowei/chatgpt-env-pow-doctor/releases">
    <img src="https://img.shields.io/github/v/release/siuserxiaowei/chatgpt-env-pow-doctor?include_prereleases" alt="Release v1.0.0" />
  </a>
  <a href="https://github.com/siuserxiaowei/chatgpt-env-pow-doctor/stargazers">
    <img src="https://img.shields.io/github/stars/siuserxiaowei/chatgpt-env-pow-doctor?style=social" alt="GitHub Stars" />
  </a>
</p>

<p>
  <strong>English</strong> | <a href="README_ZH.md">简体中文</a> | <a href="README_ZH-TW.md">繁體中文</a>
</p>

```text
================================================================
  ChatGPT / Codex / Gemini Env & PoW Doctor  v1.0.0
================================================================
  Health Score: 65/100  [Grade C]  Degradation Risk
  Meter:        [█████████████░░░░░░░]  mode=live

  [1] Cloudflare Edge Trace (chatgpt.com/cdn-cgi/trace)
      Exit IP: 203.0.113.42   Region: JP (SUPPORTED)   Edge PoP: NRT
      WARP: off   TLS: TLSv1.3   HTTP: http/2   Latency: 142ms

  [2] Public IP / ASN / Datacenter Heuristics
      ASN / Org: AS14061 — DigitalOcean, LLC  [DATACENTER / SHARED VPN RISK]
      IPv4/IPv6: [CONSISTENT] IPv4=203.0.113.42 | IPv6=N/A

  [3] Core AI Endpoint Reachability & Latency
      [ OK ] ChatGPT Edge (cdn-cgi/trace)   HTTP 200 (142ms)
      [ OK ] OpenAI API                     HTTP 421 (196ms)
      [ OK ] OpenAI Auth                    HTTP 302 (188ms)
      [ OK ] Google Gemini                  HTTP 200 (215ms)

  [4] Sentinel PoW Difficulty Interpreter
      Input: 000002 -> Normalized: 000002   Tier: High PoW Degradation Risk
```

</div>

---

## Why This Exists

When ChatGPT or Codex suddenly feels noticeably weaker ("降智"), loses browsing/Canvas/tools, loops on Cloudflare challenges, or fails checkout, the root cause is almost always one of five diagnosable environment signals:

1. **Unsupported exit region** (`CN`, `HK`, `MO`, `RU`, `BY`, `IR`, `KP`, etc.) or sensitive Cloudflare edge PoP (`HKG` / `MFM`).
2. **Noisy datacenter / shared VPN ASN** (DigitalOcean, Vultr, Hetzner, OVH, AWS, Alibaba, etc.) triggering stricter OpenAI Sentinel risk scoring.
3. **IPv4 / IPv6 split-tunnel mismatch** where ChatGPT hits one route while general traffic exits in another country.
4. **Strict Sentinel Proof-of-Work (PoW) difficulty** (`000008`, `000002`, `000000`) indicating elevated session scrutiny.
5. **High latency or regional HTTP 403/451 blocks** across `chatgpt.com`, `api.openai.com`, `auth.openai.com`, and `gemini.google.com`.

`chatgpt-env-pow-doctor` checks all of these locally in one command — **zero external npm or pip dependencies**, cross-platform (macOS / Linux / Windows), and read-only.

---

## Quick Start

### 1. Run via Node.js (>= 18, zero dependencies)

```bash
# Run directly from GitHub with npx (no manual clone needed)
npx github:siuserxiaowei/chatgpt-env-pow-doctor

# Or clone and run locally
git clone https://github.com/siuserxiaowei/chatgpt-env-pow-doctor.git
cd chatgpt-env-pow-doctor
node ./bin/chatgpt-doctor.mjs

# Include your observed Sentinel PoW hex difficulty from Chrome DevTools
node ./bin/chatgpt-doctor.mjs --pow 000002

# Instant offline PoW interpretation + JSON output (great for scripts / CI / AI agents)
node ./bin/chatgpt-doctor.mjs --offline --pow 000002 --json

# Enterprise VAT Net-Cost Estimator (China 3% VAT special invoice vs normal invoice)
node ./bin/chatgpt-doctor.mjs --vat-calc --seats 5 --unit-price 1520 --tax-rate 0.03
```

### 2. Run via Python 3 (>= 3.9, stdlib only)

```bash
# Full live environment check
python3 ./python/chatgpt_doctor.py

# Pass observed Sentinel PoW difficulty & custom timeout
python3 ./python/chatgpt_doctor.py --pow 000008 --timeout 4000

# Machine-readable JSON output
python3 ./python/chatgpt_doctor.py --json

# Enterprise VAT Net-Cost Estimator
python3 ./python/chatgpt_doctor.py --vat-calc --seats 5 --unit-price 1520 --tax-rate 0.03
```

### 3. Browser Console Inspector (Read-Only, Zero Extensions)

If your browser uses a separate proxy extension / PAC file from your terminal:

1. Open `https://chatgpt.com` and open DevTools (`F12` or `Cmd+Option+I`) -> **Console**.
2. Paste [`browser/pow-inspector.js`](browser/pow-inspector.js) and press Enter.
3. It checks same-origin `/cdn-cgi/trace`, local timezone vs exit-region friction, `navigator.webdriver`, WebRTC notice, and prints exact steps to read `proofofwork.difficulty` in DevTools Network tab.

> **Privacy Guarantee**: `browser/pow-inspector.js` is strictly local and read-only. It never reads cookies, `localStorage`, `sessionStorage`, `Authorization` headers, or access tokens, and sends zero data to any third-party server.

### 4. Use as an AI Agent Skill (Claude Code / Codex / OpenClaw / Antigravity)

This repository ships a standard Agent Skill at [`skills/chatgpt-env-pow-doctor/SKILL.md`](skills/chatgpt-env-pow-doctor/SKILL.md):

```bash
# Example: copy or symlink into your local agent skills directory
mkdir -p ~/.agents/skills
cp -R skills/chatgpt-env-pow-doctor ~/.agents/skills/chatgpt-env-pow-doctor
```

Your coding agent can then automatically run `--json` diagnostics whenever you ask *"Why is my ChatGPT/Codex degraded or blocked?"*.

---

## 🌐 Online Web Tools & Project Sponsor

Prefer a browser UI with zero CLI setup, or managing team procurement & China mainland VAT invoices? This open-source utility is maintained with support from **PayForGPT**, which also hosts free, no-login companion web tools:

| Free Companion Tool / Resource | What It Checks / Solves | Link |
| :--- | :--- | :--- |
| **Online ChatGPT PoW Checker (EN / 简 / 繁)** | Visual Sentinel `proofofwork.difficulty` analyzer, 5 capability probes & PNG result card export | [payforgpt.com/tools/jiangzhi-check?lang=en](https://payforgpt.com/tools/jiangzhi-check?lang=en) |
| **6-Dimension AI Account Env Checker (EN / 简 / 繁)** | Browser-side check for exit region/ASN, timezone/locale match, ChatGPT/Codex/Claude/Gemini availability & PNG card export | [payforgpt.com/tools/env-check?lang=en](https://payforgpt.com/tools/env-check?lang=en) |
| **ChatGPT / Claude / Gemini Plan & API Break-Even** | 30-second multi-AI plan selector and subscription vs pay-as-you-go API break-even calculator | [payforgpt.com/tools/ai-plan-selector](https://payforgpt.com/tools/ai-plan-selector) |
| **Universal AI Markdown Cleaner** | Strip DeepSeek `<think>` tags & citation noise, protect `$a*b*c$` LaTeX math, export clean Markdown / Word | [payforgpt.com/tools/chatgpt-markdown](https://payforgpt.com/tools/chatgpt-markdown) |
| **HK / Macau & Global Payment Guide** | Transparent HKD/MOP comparison & unsupported-country card-decline troubleshooting | [payforgpt.com/en](https://payforgpt.com/en) · [繁體價格頁](https://payforgpt.com/zh-hant/price) |
| **Cross-Border Tax & VAT Comparator** | Compare 0-markup general invoice vs 3% VAT special invoice after-tax cost | [payforgpt.com/tools/cross-border-tax-compare](https://payforgpt.com/tools/cross-border-tax-compare) |
| **Codex / Antigravity / Claude Quota Reset Tracker** | Live rolling/weekly quota reset countdown & PST-to-local timezone converter | [payforgpt.com/tools/quota-reset-tracker](https://payforgpt.com/tools/quota-reset-tracker) |
| **AI KYC & Account Ban Risk Self-Check** | Diagnose Claude / ChatGPT / Gemini regional, card, and login risk signals locally | [payforgpt.com/tools/kyc-ban-risk-check](https://payforgpt.com/tools/kyc-ban-risk-check) |
| **Local ChatGPT Session JSON Inspector** | Browser-only validator for temporary Session JSON structure and expiry (zero upload) | [payforgpt.com/tools/session-inspector](https://payforgpt.com/tools/session-inspector) |
| **International Card Decline Troubleshooter** | Pinpoint card-decline causes and compare multi-currency subscription costs | [payforgpt.com/tools/payment-decline-check](https://payforgpt.com/tools/payment-decline-check) |
| **Codex & Dual-Model ROI Calculator** | Estimate break-even across ChatGPT Plus / 5x / 20x and dual-model dev workflows | [payforgpt.com/tools/codex-pro-roi-calculator](https://payforgpt.com/tools/codex-pro-roi-calculator) |
| **Enterprise Procurement & VAT Invoice** | Corporate / university procurement with Alipay / corporate bank transfer + China mainland VAT invoice (e.g., verified B2B policy: `ChatGPT 20x 满 5 套起 ¥1,520/套含 3% 专票`) | [payforgpt.com/qiye-caigou](https://payforgpt.com/qiye-caigou) · [繁體專區](https://payforgpt.com/zh-hant) |

> **Transparency Disclosure**: PayForGPT is an independent third-party service and is **not** affiliated with OpenAI, Google, or Anthropic. Payment options include Alipay and corporate bank transfer with China mainland VAT invoices (0-markup general invoice / 3% VAT special invoice for eligible teams). Refund terms are explicitly scoped (`充值失败全额退款`; Gemini Turkey tier: `质保订阅，非违规掉订阅按剩余天数按比例退款，封号不换`).

### 2026-12 Latest Diagnostics, Quota & Model Guides

- **Codex CLI 0.174 Cloud & `/status` Quota Guide**: [payforgpt.com/blog/codex-cli-0-174-cloud-chat-status-quota-guide-2026](https://payforgpt.com/blog/codex-cli-0-174-cloud-chat-status-quota-guide-2026)
- **Antigravity Dec 2026 Terms, Argon Removal & Low-Quota Alerts**: [payforgpt.com/blog/antigravity-december-2026-terms-argon-removed-quota-guide](https://payforgpt.com/blog/antigravity-december-2026-terms-argon-removed-quota-guide) · [Login `not eligible` / Verify Loop Fix](https://payforgpt.com/blog/antigravity-login-not-eligible-verify-loop-fix-2026)
- **AI KYC, Virtual Card & Account Migration Checklist**: [payforgpt.com/blog/ai-kyc-ban-virtual-card-migration-2026](https://payforgpt.com/blog/ai-kyc-ban-virtual-card-migration-2026)
- **Dec 2026 Model Comparisons**: [GPT-6.2 Astra/Sol vs Claude Fable 5.2/Opus 5.5](https://payforgpt.com/blog/gpt-6-2-astra-sol-vs-claude-fable-5-2-opus-5-5-guide-2026) · [GPT-6.2 Astra/Sol vs Gemini 4 Neon/Carbon](https://payforgpt.com/blog/gpt-6-2-astra-sol-vs-gemini-4-neon-carbon-guide-2026) · [HK GPT-6.2, Gemini 4 Neon & Codex Guide (EN)](https://payforgpt.com/en/hong-kong-gpt-6-2-gemini-4-neon-codex-guide)

---

### 2026-12 Invoicing Update & Related Pages

> **2026-12 invoicing update**: VAT special invoices issued by the PayForGPT domestic compliant entity now use the **3% small-scale / micro-enterprise VAT special invoice** rate (1–4 seats: 0% markup e-fapiao same day; 5+ seats or corporate/university buyers: 3% special invoice, bank transfer and stamped contract). The old "6% special invoice" wording is retired. For invoicing and B2B procurement, contact dedicated WeChat `siuserxiaowei` before payment (retail order support stays on WeChat `TokenBuddy`).

- Service boundaries, temporary-Session handling and after-sales rules: [PayForGPT Trust & Safety](https://payforgpt.com/trust)
- Codex quota and choosing Plus / Pro 5x / Pro 20x: [Codex plans on PayForGPT](https://payforgpt.com/codex)

## What It Checks

| Check | Endpoint / Method | What It Catches |
| :--- | :--- | :--- |
| **1. Cloudflare Edge Trace** | `GET https://chatgpt.com/cdn-cgi/trace` | Exit IP, ISO country (`loc`), edge PoP (`colo`), `warp`, `tls`, `http`, latency, unsupported OpenAI regions (`CN`/`HK`/`MO`/`RU`/etc.) |
| **2. Public IP & ASN Heuristics** | `ipwho.is` (fallback `ipapi.co`) + `ipify` IPv4/IPv6 | Noisy cloud/VPS ASNs (DigitalOcean, Vultr, Hetzner, OVH, AWS, GCP, Alibaba, Tencent, etc.) and IPv4/IPv6 split-tunnel mismatch |
| **3. AI Endpoint Matrix** | `chatgpt.com`, `api.openai.com`, `auth.openai.com`, `gemini.google.com` | Reachability, HTTP status (`403`/`451` geo-block detection), and latency (`--timeout`) |
| **4. PoW Difficulty Interpreter** | `--pow <hex>` | Decodes Sentinel `proofofwork.difficulty` into severity tier, relative hash work, and fix checklist |
| **5. Health Score (0–100)** | Deterministic scoring engine | Grade `A`–`F`, itemized score deductions, actionable checklist, and `--json` schema for CI/agents |
| **6. Team VAT Net-Cost Estimator** | `--vat-calc` | Computes gross total, deductible 3% input VAT, net ex-tax cost per seat, and optional normal-invoice comparison |

---

## Sentinel PoW Difficulty Reference

In Chrome DevTools (`Network` -> filter `chat-requirements` -> `Response` -> `proofofwork.difficulty`), a **smaller** hex target requires exponentially more browser hash iterations and indicates higher risk scrutiny:

| Hex Difficulty (`proofofwork.difficulty`) | Tier | Meaning & Recommended Action |
| :--- | :--- | :--- |
| `000032` or higher (e.g. `00003a`, `000100`) | **Clean** | Normal low-scrutiny session; full model routing and tools expected. |
| `000008` – `000031` | **Mild Scrutiny** | Shared proxy or moderate IP reputation dip; consider a cleaner residential/ISP exit. |
| `000002` – `000007` | **High PoW Degradation Risk** | Strongly correlated with ChatGPT degradation ("降智"), missing tools/search, or weaker fallback responses. Switch off datacenter VPS/shared VPN IPs and verify IPv4/IPv6 consistency. |
| `000000` – `000001` | **Severe Risk** | Extreme risk score; high probability of Cloudflare loops, severe degradation, or session blocks. Change exit IP immediately and re-test in a clean browser profile. |

---

## CLI Options

```text
--pow <hex>               Interpret OpenAI Sentinel PoW difficulty (e.g. 000032, 000008, 000002, 000000)
--timeout <ms>            Network probe timeout in ms (default: 5000)
--offline                 Skip live network probes (instant offline execution)
--json                    Output machine-readable JSON
--no-color                Disable ANSI colors (also respects NO_COLOR env var)
--vat-calc                Run China Enterprise VAT Net-Cost Estimator
  --seats <n>             Number of seats (default: 5)
  --unit-price <rmb>      Tax-inclusive unit price in RMB (default: 1520)
  --tax-rate <rate>       VAT special invoice rate as decimal (default: 0.03, small-scale/micro-enterprise VAT special invoice)
  --normal-unit-price <n> Optional normal-invoice unit price for side-by-side comparison
-v, --version             Print version
-h, --help                Show usage
```

---

## Running Tests Locally

Both Node.js (`node:test`) and Python (`unittest`) test suites require zero third-party packages:

```bash
# Node.js unit tests
npm test

# Python unit tests
python3 -m unittest discover -s tests -p "test_*.py" -v
```

---

## 📡 Separating Network PoW Degradation from Developer Phone / KYC Verification

When `chatgpt-env-pow-doctor` reports a clean IP/ASN and healthy Sentinel PoW (`>= 000032`), yet OpenAI Codex or Anthropic Claude Code still blocks onboarding or triggers re-verification, the bottleneck is usually **phone number type (VoIP / disposable SMS vs. real carrier SIM) or Persona KYC mismatch** rather than exit-node quality:

- [OpenAI / Codex Developer Phone Verification & Physical SIM Guide](https://getgiffgaff.com/guides/codex-phone-verification/) — Explains why shared SMS pools trigger Codex verification loops and how to verify with a long-term controllable physical SIM.
- [Claude & Claude Code KYC / Phone Verification Troubleshooting Guide](https://getgiffgaff.com/en/guides/claude-code-kyc-phone-verification/) — Step-by-step checklist for separating IP/region mismatches from phone and identity verification blocks on Claude Code.
- [UK +44 E.164 Number Formatter — Free Local Browser Tool](https://getgiffgaff.com/tools/uk-number-formatter/) — Zero-login, browser-local formatter that converts `07xxx` UK mobile numbers into strict `+44 7xxx` E.164 format required by developer SMS forms.

---

## Star History

<a href="https://www.star-history.com/#siuserxiaowei/chatgpt-env-pow-doctor&Date">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=siuserxiaowei/chatgpt-env-pow-doctor&type=Date&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=siuserxiaowei/chatgpt-env-pow-doctor&type=Date" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=siuserxiaowei/chatgpt-env-pow-doctor&type=Date" />
 </picture>
</a>

---

## Related Guides

- [hk-macau-chatgpt-guide-2026](https://github.com/siuserxiaowei/hk-macau-chatgpt-guide-2026) — Hong Kong & Macau ChatGPT Plus/Pro card-decline troubleshooting, HKD comparison & GBA enterprise invoicing guide (繁體中文)
- [chatgpt-china-invoice-reimbursement-guide](https://github.com/siuserxiaowei/chatgpt-china-invoice-reimbursement-guide) — China enterprise & university AI procurement compliance and VAT invoice checklist
- [chatgpt-china-enterprise-reimbursement-kit](https://github.com/siuserxiaowei/chatgpt-china-enterprise-reimbursement-kit) — Open-source templates for OA memos, accounting journal entries, 3-vendor quotes & 3% VAT special invoice workflows
- [payforgpt-env-pow-checker](https://github.com/siuserxiaowei/payforgpt-env-pow-checker) — Companion local-only bilingual Chrome extension for one-click exit region & PoW difficulty checks
- [ai-subscription-codex-invoice-handbook](https://github.com/siuserxiaowei/ai-subscription-codex-invoice-handbook) — 2026 AI subscription tier reference, Codex CLI config template, China 3% VAT invoice checklist & HK/MO/TW payment troubleshooting
- [PayForGPT — ChatGPT 充值 / Codex 充值](https://payforgpt.com/) · [ChatGPT 国内开票指南 (`/invoices`)](https://payforgpt.com/invoices) · [About PayForGPT (`/about`)](https://payforgpt.com/about) — Independent third-party subscription reference & domestic VAT invoicing specs

## License

[MIT](LICENSE)
