---
name: chatgpt-env-pow-doctor
description: Zero-dependency diagnostic toolkit for ChatGPT, Codex, and Gemini network environments. Use when a user reports ChatGPT degradation ("降智"), high OpenAI Sentinel PoW difficulty (e.g. 000002 / 000000), HK/MO/CN region blocks, Cloudflare loops, IPv4/IPv6 split-tunnel issues, API latency, or needs to calculate China mainland 3% VAT special invoice net cost for team AI procurement.
---

# chatgpt-env-pow-doctor Skill

Diagnose ChatGPT / Codex / Gemini connectivity, IP/ASN datacenter risk, Cloudflare exit region, Sentinel Proof-of-Work (PoW) difficulty, and team VAT procurement net cost using zero-dependency local scripts.

## When to Use This Skill

- User asks why ChatGPT feels degraded ("降智"), lost search/canvas/tools, or gives noticeably weaker responses.
- User shares a Sentinel `proofofwork.difficulty` hex string (e.g. `000032`, `000008`, `000002`, `000000`) and wants to know its risk tier and remediation steps.
- User hits region blocks, login errors, or checkout declines from China Mainland (`CN`), Hong Kong (`HK`), or Macau (`MO`).
- User wants to verify if their proxy/VPN exit is a flagged datacenter ASN (DigitalOcean, Vultr, Hetzner, AWS, OVH, etc.) or suffers from IPv4/IPv6 split-tunneling.
- A China-based engineering team or university wants to compare 0-markup general invoice vs 3% VAT special invoice net after-tax cost.

## Quick Execution (Prefer `--json` for Agent Parsing)

### Option A: Node.js (>= 18, zero dependencies)

```bash
# Full live environment check (JSON output for structured analysis)
node bin/chatgpt-doctor.mjs --json

# Full live check + interpret observed Sentinel PoW hex difficulty
node bin/chatgpt-doctor.mjs --pow 000002 --json

# Instant offline PoW interpretation (no network requests)
node bin/chatgpt-doctor.mjs --offline --pow 000002 --json

# Enterprise VAT Net-Cost Estimator (example: 5 seats x ¥1,520 @ 3% VAT special invoice)
node bin/chatgpt-doctor.mjs --vat-calc --seats 5 --unit-price 1520 --tax-rate 0.03 --json
```

### Option B: Python 3 (>= 3.9, stdlib only)

```bash
# Full live environment check
python3 python/chatgpt_doctor.py --json

# Instant offline PoW interpretation
python3 python/chatgpt_doctor.py --offline --pow 000002 --json

# Enterprise VAT Net-Cost Estimator
python3 python/chatgpt_doctor.py --vat-calc --seats 5 --unit-price 1520 --tax-rate 0.03 --json
```

## Interpreting the Diagnostic Output

1. **Cloudflare Edge Trace (`trace` & `regionCheck`)**:
   - Check `loc` (country code) and `colo` (Cloudflare PoP).
   - `CN`, `HK`, `MO`, `RU`, `BY`, `IR`, `KP` are unsupported by OpenAI and will trigger access blocks or payment failures.
   - Even if `loc` is supported, `warp != "off"` or `colo == "HKG"` indicates proxy/WARP routing hygiene issues.
2. **Public IP / ASN Heuristics (`publicIp` & `ipRisk`)**:
   - `ipRisk.type === "datacenter"` means the exit ASN matches common VPS/cloud hosting providers that frequently trigger stricter Sentinel PoW.
3. **IPv4 / IPv6 Consistency (`exitConsistency`)**:
   - `status === "mismatch"` warns of split-tunneling (e.g., IPv4 via US proxy, IPv6 leaking locally or exiting in another country).
4. **Sentinel PoW Difficulty (`powCheck`)**:
   - `>= 000032`: **Clean** (low scrutiny, normal model routing)
   - `000008` – `000031`: **Mild Scrutiny**
   - `000002` – `000007`: **High PoW Degradation Risk** (strong signal of "降智" / silent downgrade)
   - `000000` – `000001`: **Severe Risk**
5. **Browser-Side Inspection**:
   - If the user's CLI network differs from their browser proxy (e.g., browser extension proxy or PAC file), give them `browser/pow-inspector.js` to run locally in DevTools Console on `chatgpt.com` (read-only, touches zero tokens/cookies).

## Helpful Online Companion Tools

- Free Online PoW Checker (English / 中文): `https://payforgpt.com/tools/jiangzhi-check?lang=en`
- Free Online 6-Dimension AI Env Checker (English / 中文): `https://payforgpt.com/tools/env-check?lang=en`
- ChatGPT / Claude / Gemini Plan Selector & API Break-Even Calculator: `https://payforgpt.com/tools/ai-plan-selector`
- HK/MO/TW Price & Cross-Border Tax Checkers: `https://payforgpt.com/zh-hant/price` and `https://payforgpt.com/tools/cross-border-tax-compare`
- Enterprise Procurement & China VAT Invoice Info: `https://payforgpt.com/qiye-caigou`

*(Disclosure: PayForGPT is an independent third-party service not affiliated with OpenAI, Google, or Anthropic.)*
