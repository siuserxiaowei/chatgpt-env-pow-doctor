#!/usr/bin/env python3
"""
chatgpt-env-pow-doctor — Zero-dependency Python 3 CLI & library
Diagnoses ChatGPT / Codex / Gemini PoW degradation, IP/ASN datacenter risk,
region blocks (CN/HK/MO), IPv4/IPv6 exit consistency, endpoint latency & team VAT net cost.
Requires Python >= 3.9 (stdlib only).
"""

from __future__ import annotations

import argparse
import concurrent.futures
from datetime import datetime, timezone
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

VERSION = "1.0.0"

UNSUPPORTED_REGIONS = {
    "CN", "HK", "MO", "RU", "BY", "IR", "KP", "SY", "CU", "AF",
    "VE", "SD", "SS", "LY", "YE", "SO", "ER", "MM", "CF", "CD", "ZW",
}

SUPPORTED_REGIONS = {
    "US", "JP", "SG", "TW", "GB", "CA", "DE", "FR", "AU", "NZ", "KR",
    "NL", "SE", "CH", "NO", "DK", "FI", "IE", "IT", "ES", "PT", "BE",
    "AT", "PL", "CZ", "IL", "AE", "IN", "MY", "TH", "VN", "PH", "ID",
    "BR", "MX", "AR", "CL", "CO", "ZA", "TR", "UA", "RO", "HU", "GR",
    "SK", "BG", "HR", "SI", "EE", "LV", "LT", "LU", "IS", "MT", "CY",
}

RISKY_EDGE_COLOS = {
    "HKG", "MFM", "PEK", "PVG", "SHA", "CAN", "SZX", "CTU", "TSN",
    "CKG", "HGH", "XIY", "WUH", "NKG", "CGO", "DLC", "SHE", "TAO",
    "XMN", "FOC", "CSX", "KMG", "DME", "LED", "SVO", "MSQ",
}

DATACENTER_KEYWORDS = [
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
]

CORE_ENDPOINTS = [
    {"id": "chatgpt_trace", "label": "ChatGPT Edge (cdn-cgi/trace)", "url": "https://chatgpt.com/cdn-cgi/trace"},
    {"id": "openai_api", "label": "OpenAI API", "url": "https://api.openai.com"},
    {"id": "openai_auth", "label": "OpenAI Auth", "url": "https://auth.openai.com"},
    {"id": "gemini_web", "label": "Google Gemini", "url": "https://gemini.google.com"},
]


def parse_cloudflare_trace(text: str) -> Dict[str, str]:
    result: Dict[str, str] = {}
    if not isinstance(text, str) or not text.strip():
        return result
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if key:
            result[key] = value
    return result


def classify_region(country_code: Optional[str], colo: Optional[str] = None) -> Dict[str, Any]:
    code = (country_code or "").strip().upper()
    edge_colo = (colo or "").strip().upper()
    colo_warning = bool(edge_colo and edge_colo in RISKY_EDGE_COLOS)

    if not code:
        return {
            "code": "UNKNOWN",
            "colo": edge_colo or "UNKNOWN",
            "status": "unknown",
            "coloWarning": colo_warning,
            "summary": "Could not determine exit region from Cloudflare edge trace.",
        }

    if code in UNSUPPORTED_REGIONS:
        return {
            "code": code,
            "colo": edge_colo or "UNKNOWN",
            "status": "unsupported",
            "coloWarning": True,
            "summary": f"Region {code} is on OpenAI's unsupported/restricted list (high block & checkout-failure risk).",
        }

    if code in SUPPORTED_REGIONS:
        summary = (
            f"Region {code} is supported, but Cloudflare routed via sensitive edge PoP {edge_colo}; check proxy split-routing."
            if colo_warning
            else f"Region {code} is supported by OpenAI / ChatGPT (edge PoP: {edge_colo or 'N/A'})."
        )
        return {
            "code": code,
            "colo": edge_colo or "UNKNOWN",
            "status": "supported",
            "coloWarning": colo_warning,
            "summary": summary,
        }

    return {
        "code": code,
        "colo": edge_colo or "UNKNOWN",
        "status": "unknown",
        "coloWarning": colo_warning,
        "summary": f"Region {code} is not in the built-in common allow/block table; verify against OpenAI's supported countries list.",
    }


def classify_asn_risk(
    asn: Optional[str] = None,
    org: Optional[str] = None,
    isp: Optional[str] = None,
    hosting: Optional[bool] = None,
    proxy: Optional[bool] = None,
) -> Dict[str, Any]:
    combined = f"{asn or ''} {org or ''} {isp or ''}".lower().strip()
    if not combined and hosting is None and proxy is None:
        return {
            "type": "unknown",
            "matchedKeyword": None,
            "riskLevel": "unknown",
            "summary": "Public ASN / ISP metadata unavailable.",
        }

    matched_keyword = None
    for kw in DATACENTER_KEYWORDS:
        if kw in combined:
            matched_keyword = kw
            break

    if matched_keyword or hosting is True or proxy is True:
        label = (
            f'matched datacenter/cloud keyword "{matched_keyword}"'
            if matched_keyword
            else "flagged as hosting/proxy IP"
        )
        return {
            "type": "datacenter",
            "matchedKeyword": matched_keyword,
            "riskLevel": "high",
            "summary": f"Likely datacenter / shared VPN IP ({label}). Shared cloud ASNs frequently trigger stricter Sentinel PoW & silent model downgrade.",
        }

    return {
        "type": "residential_isp",
        "matchedKeyword": None,
        "riskLevel": "low",
        "summary": f"No common datacenter/VPS keywords detected ({org or isp or asn}). Appears closer to a residential or standard ISP network.",
    }


def interpret_pow_difficulty(hex_input: Any) -> Dict[str, Any]:
    raw = str(hex_input if hex_input is not None else "").strip()
    cleaned = re.sub(r"^0x", "", raw, flags=re.IGNORECASE).lower()

    if not cleaned or not re.fullmatch(r"[0-9a-f]+", cleaned):
        return {
            "valid": False,
            "raw": raw,
            "normalizedHex": None,
            "numericValue": None,
            "tier": "Invalid",
            "severity": "invalid",
            "relativeWorkMultiplier": None,
            "summary": f'Invalid PoW difficulty "{raw}". Expected hexadecimal string such as 000032, 000008, 000002, or 000000.',
            "fixes": [
                "Copy the exact `proofofwork.difficulty` hex string from Chrome DevTools -> Network -> `sentinel/chat-requirements`."
            ],
        }

    normalized_hex = cleaned[:6] if len(cleaned) >= 6 else cleaned.ljust(6, "0")
    numeric_value = int(normalized_hex, 16)
    baseline = 0x000032
    relative_work = 100.0 if numeric_value <= 0 else round(max(0.1, baseline / numeric_value), 1)

    if numeric_value >= 0x000032:
        return {
            "valid": True,
            "raw": raw,
            "normalizedHex": normalized_hex,
            "numericValue": numeric_value,
            "tier": "Clean",
            "severity": "clean",
            "relativeWorkMultiplier": relative_work,
            "summary": f"Difficulty {normalized_hex} (decimal {numeric_value}) indicates a clean, low-scrutiny session with normal model routing.",
            "fixes": [
                "Keep your current clean residential/ISP route and avoid frequent mid-session IP switching."
            ],
        }

    if numeric_value >= 0x000008:
        return {
            "valid": True,
            "raw": raw,
            "normalizedHex": normalized_hex,
            "numericValue": numeric_value,
            "tier": "Mild Scrutiny",
            "severity": "mild",
            "relativeWorkMultiplier": relative_work,
            "summary": f"Difficulty {normalized_hex} (decimal {numeric_value}, ~{relative_work}x harder than 000032) signals mild IP/session scrutiny.",
            "fixes": [
                "Prefer a cleaner residential or less-crowded ISP exit node in a supported region (US / JP / SG / TW).",
                "Avoid sharing the same proxy exit with heavy automation traffic or switching countries rapidly.",
                "Align browser timezone and Accept-Language if you notice intermittent tool/search drops.",
            ],
        }

    if numeric_value >= 0x000002:
        return {
            "valid": True,
            "raw": raw,
            "normalizedHex": normalized_hex,
            "numericValue": numeric_value,
            "tier": "High PoW Degradation Risk",
            "severity": "high",
            "relativeWorkMultiplier": relative_work,
            "summary": f'Difficulty {normalized_hex} (decimal {numeric_value}, ~{relative_work}x harder than 000032) is strongly associated with ChatGPT degradation ("降智"), missing tools/browsing, or weaker fallback responses.',
            "fixes": [
                "Switch away from noisy datacenter VPS / shared VPN IPs (e.g., DigitalOcean, Vultr, Hetzner, AWS, OVH) to a cleaner residential/ISP exit.",
                "Disable IPv6 or route both IPv4 & IPv6 through the exact same supported region so Cloudflare sees a consistent exit.",
                "Sign out, clear chatgpt.com site data, reconnect on the clean IP, and verify PoW returns to >= 000032.",
            ],
        }

    return {
        "valid": True,
        "raw": raw,
        "normalizedHex": normalized_hex,
        "numericValue": numeric_value,
        "tier": "Severe Risk",
        "severity": "severe",
        "relativeWorkMultiplier": relative_work,
        "summary": f"Difficulty {normalized_hex} (decimal {numeric_value}) indicates extreme Sentinel risk scoring — high likelihood of severe degradation, Cloudflare challenge loops, or session blocks.",
        "fixes": [
            "Immediately stop using the current exit node / shared airport IP; switch to a clean dedicated or residential ISP exit in US / JP / SG / TW.",
            "Turn off browser automation flags, aggressive fingerprint spoofers, or split-tunnel WARP chains.",
            "Test in a clean browser profile after changing IP and re-check `sentinel/chat-requirements` before resuming heavy Codex/ChatGPT work.",
        ],
    }


def detect_ip_version(ip: Optional[str]) -> Optional[int]:
    if not ip or not isinstance(ip, str):
        return None
    trimmed = ip.strip()
    if re.fullmatch(r"(\d{1,3}\.){3}\d{1,3}", trimmed):
        return 4
    if ":" in trimmed:
        return 6
    return None


def check_ip_exit_consistency(
    trace_ip: Optional[str] = None,
    ipv4: Optional[str] = None,
    ipv6: Optional[str] = None,
) -> Dict[str, Any]:
    clean_trace = trace_ip.strip() if isinstance(trace_ip, str) and trace_ip.strip() else None
    clean_v4 = ipv4.strip() if isinstance(ipv4, str) and ipv4.strip() else None
    clean_v6 = ipv6.strip() if isinstance(ipv6, str) and ipv6.strip() else None
    trace_ver = detect_ip_version(clean_trace)

    if not clean_trace or (not clean_v4 and not clean_v6):
        return {
            "status": "unknown",
            "traceIpVersion": trace_ver,
            "traceIp": clean_trace,
            "ipv4": clean_v4,
            "ipv6": clean_v6,
            "summary": "Insufficient IP probe data to verify IPv4/IPv6 exit consistency.",
        }

    if trace_ver == 4 and clean_v4 and clean_trace == clean_v4:
        return {
            "status": "consistent",
            "traceIpVersion": 4,
            "traceIp": clean_trace,
            "ipv4": clean_v4,
            "ipv6": clean_v6,
            "summary": f"Consistent IPv4 exit ({clean_trace}) across ChatGPT Cloudflare edge and public IP probe.",
        }

    if trace_ver == 6 and clean_v6 and clean_trace.lower() == clean_v6.lower():
        return {
            "status": "ipv6_preferred_consistent",
            "traceIpVersion": 6,
            "traceIp": clean_trace,
            "ipv4": clean_v4,
            "ipv6": clean_v6,
            "summary": f"Consistent IPv6 exit ({clean_trace}). Note: if your IPv4 proxy and IPv6 route exit in different countries, consider routing IPv6 via the same proxy or preferring IPv4.",
        }

    if trace_ver == 6 and not clean_v6 and clean_v4:
        return {
            "status": "mismatch",
            "traceIpVersion": 6,
            "traceIp": clean_trace,
            "ipv4": clean_v4,
            "ipv6": clean_v6,
            "summary": f"Split-tunnel warning: ChatGPT reached via IPv6 ({clean_trace}) while general IPv4 exited via {clean_v4}. Mixed IPv4/IPv6 paths often cause region mismatch & PoW spikes.",
        }

    return {
        "status": "mismatch",
        "traceIpVersion": trace_ver,
        "traceIp": clean_trace,
        "ipv4": clean_v4,
        "ipv6": clean_v6,
        "summary": f"Exit IP mismatch: ChatGPT Cloudflare trace saw {clean_trace} while public probe saw IPv4={clean_v4 or 'N/A'} / IPv6={clean_v6 or 'N/A'}. Check rule-based proxy split-routing.",
    }


def calculate_vat_net_cost(
    seats: float = 5,
    unit_price: float = 1520,
    tax_rate: float = 0.03,
    normal_unit_price: Optional[float] = None,
) -> Dict[str, Any]:
    if seats <= 0:
        raise ValueError("seats must be a positive number")
    if unit_price <= 0:
        raise ValueError("unit_price must be a positive number")
    if tax_rate < 0 or tax_rate >= 1:
        raise ValueError("tax_rate must be between 0 and 1 (e.g., 0.03 for 3%)")

    gross_total = round(seats * unit_price, 2)
    net_ex_tax_total = round(gross_total / (1.0 + tax_rate), 2)
    deductible_vat_total = round(gross_total - net_ex_tax_total, 2)
    effective_unit_net_cost = round(unit_price / (1.0 + tax_rate), 2)
    vat_per_seat = round(unit_price - effective_unit_net_cost, 2)

    normal_comparison = None
    if normal_unit_price is not None and normal_unit_price > 0:
        normal_gross_total = round(seats * normal_unit_price, 2)
        net_savings = round(normal_gross_total - net_ex_tax_total, 2)
        if net_savings > 0:
            rec = (
                f"For a general VAT taxpayer (一般纳税人), the {tax_rate * 100:.0f}% special VAT invoice saves "
                f"¥{net_savings:.2f} in net after-tax cost compared with the normal-invoice quote."
            )
        else:
            rec = (
                f"Normal invoice has a lower net cost by ¥{abs(net_savings):.2f} "
                f"(or if your entity is a small-scale taxpayer / university that cannot credit input VAT)."
            )
        normal_comparison = {
            "normalUnitPrice": round(normal_unit_price, 2),
            "normalGrossTotal": normal_gross_total,
            "netSavingsWithSpecialVat": net_savings,
            "recommendation": rec,
        }

    return {
        "seats": seats,
        "unitPrice": round(unit_price, 2),
        "taxRate": tax_rate,
        "taxRatePercent": f"{tax_rate * 100:.0f}%",
        "grossTotal": gross_total,
        "deductibleVatTotal": deductible_vat_total,
        "netExTaxTotal": net_ex_tax_total,
        "effectiveUnitNetCost": effective_unit_net_cost,
        "vatPerSeat": vat_per_seat,
        "normalComparison": normal_comparison,
        "referenceNote": "Verified B2B reference tier: ChatGPT 20x 满 5 套起 ¥1,520/套含 3% 专票 (for eligible corporate / team procurement).",
        "disclaimer": "Actual input-VAT credit eligibility depends on your organization's taxpayer status (一般纳税人 vs 小规模纳税人/高校科研单位) and internal finance rules.",
    }


def compute_health_score(
    region_check: Optional[Dict[str, Any]] = None,
    trace: Optional[Dict[str, Any]] = None,
    ip_risk: Optional[Dict[str, Any]] = None,
    exit_consistency: Optional[Dict[str, Any]] = None,
    endpoints: Optional[List[Dict[str, Any]]] = None,
    pow_check: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    score = 100
    deductions: List[Dict[str, Any]] = []
    fixes: List[str] = []

    def add_deduction(points: int, reason: str) -> None:
        nonlocal score
        score -= points
        deductions.append({"points": points, "reason": reason})

    def add_fix(fix: str) -> None:
        if fix and fix not in fixes:
            fixes.append(fix)

    if region_check:
        if region_check["status"] == "unsupported":
            add_deduction(45, f"Unsupported OpenAI region ({region_check['code']})")
            add_fix(f"Switch your exit route out of {region_check['code']} to a supported region such as US, JP, SG, or TW.")
            if region_check["code"] in ("HK", "MO"):
                add_fix("Hong Kong / Macau IPs and cards are unsupported by OpenAI; use a non-HK/MO supported exit for ChatGPT/Codex and verify billing compatibility.")
        elif region_check["status"] == "unknown":
            add_deduction(10, f"Exit region could not be verified ({region_check['code']})")
            add_fix("Verify your Cloudflare edge trace at https://chatgpt.com/cdn-cgi/trace to confirm exit country.")
        elif region_check.get("coloWarning"):
            add_deduction(10, f"Sensitive Cloudflare edge PoP ({region_check['colo']})")
            add_fix(f"Cloudflare routed through {region_check['colo']}; ensure chatgpt.com and auth.openai.com bypass local/HK PoPs cleanly.")

    if trace and trace.get("warp") and str(trace["warp"]).lower() != "off":
        add_deduction(10, f"Cloudflare WARP active ({trace['warp']})")
        add_fix("Cloudflare WARP shared exits frequently increase Sentinel PoW difficulty; prefer a clean residential/ISP route.")

    if ip_risk and ip_risk.get("type") == "datacenter":
        add_deduction(20, f"Datacenter / cloud ASN detected ({ip_risk.get('matchedKeyword') or 'hosting/proxy'})")
        add_fix("Move ChatGPT/Codex traffic off noisy cloud/VPS ASNs onto a cleaner residential or low-contention ISP IP.")

    if exit_consistency and exit_consistency.get("status") == "mismatch":
        add_deduction(15, "IPv4 / IPv6 or proxy split-tunnel exit mismatch")
        add_fix("Ensure IPv4 and IPv6 for chatgpt.com / openai.com exit from the same region, or disable IPv6 leakage on the proxy tunnel.")

    if endpoints:
        endpoint_penalty = 0
        slow_count = 0
        for ep in endpoints:
            if not ep.get("reachable"):
                endpoint_penalty += 10
                ep_reason = ep.get("error") or ("HTTP " + str(ep.get("status")))
                add_fix(f"Check DNS/TLS/proxy rules for {ep['url']} ({ep_reason}).")
            elif ep.get("status") in (403, 451):
                endpoint_penalty += 8
                add_fix(f"{ep['label']} returned HTTP {ep['status']}; this often indicates regional geo-blocking or WAF challenge.")
            elif isinstance(ep.get("latencyMs"), (int, float)) and ep["latencyMs"] > 1500:
                slow_count += 1
        if endpoint_penalty > 0:
            add_deduction(min(30, endpoint_penalty), "One or more core AI endpoints unreachable or blocked")
        if slow_count >= 2:
            add_deduction(5, "High latency (>1500ms) across multiple AI endpoints")
            add_fix("Consider switching to a lower-latency nearby supported region (e.g., JP / SG / TW / US West).")

    if pow_check and pow_check.get("valid"):
        sev = pow_check.get("severity")
        if sev == "severe":
            add_deduction(35, f"Severe Sentinel PoW difficulty ({pow_check['normalizedHex']})")
        elif sev == "high":
            add_deduction(25, f"High PoW degradation risk ({pow_check['normalizedHex']})")
        elif sev == "mild":
            add_deduction(10, f"Mild Sentinel PoW scrutiny ({pow_check['normalizedHex']})")
        if sev != "clean":
            for f in pow_check.get("fixes", []):
                add_fix(f)

    final_score = max(0, min(100, round(score)))
    if final_score >= 85:
        grade, status = "A", "Healthy"
    elif final_score >= 70:
        grade, status = "B", "Good (Minor Risks)"
    elif final_score >= 50:
        grade, status = "C", "Degradation Risk"
    elif final_score >= 30:
        grade, status = "D", "High Risk"
    else:
        grade, status = "F", "Critical"

    if not fixes:
        fixes.append("Environment looks healthy. Keep exit IP stable and avoid switching regions mid-session.")

    return {
        "score": final_score,
        "grade": grade,
        "status": status,
        "deductions": deductions,
        "fixes": fixes,
    }


def _timed_fetch(
    url: str,
    timeout_s: float,
    read_body: bool = True,
    accept: str = "*/*",
    method: str = "GET",
) -> Dict[str, Any]:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": f"chatgpt-env-pow-doctor/{VERSION}",
            "Accept": accept,
        },
        method=method,
    )
    start = time.monotonic()
    try:
        with urllib.request.urlopen(req, timeout=timeout_s) as resp:
            status = getattr(resp, "status", resp.getcode())
            body = resp.read().decode("utf-8", errors="replace") if read_body else ""
            latency_ms = int((time.monotonic() - start) * 1000)
            return {"ok": True, "status": status, "latencyMs": latency_ms, "body": body, "error": None}
    except urllib.error.HTTPError as err:
        latency_ms = int((time.monotonic() - start) * 1000)
        try:
            body = err.read().decode("utf-8", errors="replace") if read_body else ""
        except Exception:
            body = ""
        return {"ok": True, "status": err.code, "latencyMs": latency_ms, "body": body, "error": None}
    except Exception as err:
        latency_ms = int((time.monotonic() - start) * 1000)
        return {"ok": False, "status": None, "latencyMs": latency_ms, "body": "", "error": str(err)}


def _probe_public_ip_meta(timeout_s: float) -> Dict[str, Any]:
    primary = _timed_fetch("https://ipwho.is/", timeout_s, read_body=True, accept="application/json")
    if primary["ok"] and primary["status"] == 200 and primary["body"]:
        try:
            data = json.loads(primary["body"])
            if data.get("success", True) is not False and data.get("ip"):
                conn = data.get("connection") or {}
                asn_val = conn.get("asn")
                return {
                    "provider": "ipwho.is",
                    "ip": data.get("ip"),
                    "countryCode": data.get("country_code"),
                    "country": data.get("country"),
                    "city": data.get("city"),
                    "asn": f"AS{asn_val}" if asn_val else None,
                    "org": conn.get("org"),
                    "isp": conn.get("isp"),
                    "hosting": None,
                    "proxy": None,
                    "latencyMs": primary["latencyMs"],
                    "error": None,
                }
        except Exception:
            pass

    fallback = _timed_fetch("https://ipapi.co/json/", timeout_s, read_body=True, accept="application/json")
    if fallback["ok"] and fallback["status"] == 200 and fallback["body"]:
        try:
            data = json.loads(fallback["body"])
            if not data.get("error") and data.get("ip"):
                return {
                    "provider": "ipapi.co",
                    "ip": data.get("ip"),
                    "countryCode": data.get("country_code"),
                    "country": data.get("country_name"),
                    "city": data.get("city"),
                    "asn": data.get("asn"),
                    "org": data.get("org"),
                    "isp": data.get("org"),
                    "hosting": None,
                    "proxy": None,
                    "latencyMs": fallback["latencyMs"],
                    "error": None,
                }
        except Exception:
            pass

    return {
        "provider": None,
        "ip": None,
        "countryCode": None,
        "country": None,
        "city": None,
        "asn": None,
        "org": None,
        "isp": None,
        "hosting": None,
        "proxy": None,
        "latencyMs": None,
        "error": primary["error"] or fallback["error"] or "IP metadata lookup unavailable",
    }


def _probe_ip_versions(timeout_s: float) -> Tuple[Optional[str], Optional[str]]:
    short_timeout = min(timeout_s, 3.0)
    ipv4 = None
    ipv6 = None

    def fetch_ip(url: str, expected_ver: int) -> Optional[str]:
        res = _timed_fetch(url, short_timeout, read_body=True, accept="application/json")
        if res["ok"] and res["status"] == 200:
            try:
                val = json.loads(res["body"]).get("ip")
                if detect_ip_version(val) == expected_ver:
                    return val
            except Exception:
                return None
        return None

    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        f4 = pool.submit(fetch_ip, "https://api.ipify.org?format=json", 4)
        f6 = pool.submit(fetch_ip, "https://api6.ipify.org?format=json", 6)
        ipv4 = f4.result()
        ipv6 = f6.result()
    return ipv4, ipv6


def run_diagnostics(
    timeout_ms: int = 5000,
    pow_hex: Optional[str] = None,
    offline: bool = False,
) -> Dict[str, Any]:
    timestamp = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    pow_check = interpret_pow_difficulty(pow_hex) if pow_hex is not None and str(pow_hex).strip() != "" else None

    if offline:
        health = compute_health_score(pow_check=pow_check)
        return {
            "version": VERSION,
            "timestamp": timestamp,
            "mode": "offline",
            "trace": None,
            "regionCheck": None,
            "publicIp": None,
            "ipRisk": None,
            "exitConsistency": None,
            "endpoints": [],
            "powCheck": pow_check,
            "health": health,
        }

    timeout_s = max(0.2, timeout_ms / 1000.0)

    def probe_ep(ep: Dict[str, str]) -> Dict[str, Any]:
        is_trace = ep["id"] == "chatgpt_trace"
        res = _timed_fetch(
            ep["url"],
            timeout_s,
            read_body=is_trace,
            method="GET" if is_trace else "HEAD",
        )
        reachable = bool(res["ok"] and res["status"] is not None and res["status"] < 500)
        if not reachable:
            state = "error"
        elif res["status"] in (403, 451):
            state = "blocked"
        elif res["latencyMs"] > 1500:
            state = "slow"
        else:
            state = "ok"
        return {
            "id": ep["id"],
            "label": ep["label"],
            "url": ep["url"],
            "reachable": reachable,
            "status": res["status"],
            "latencyMs": res["latencyMs"],
            "state": state,
            "error": res["error"],
            "_rawBody": res["body"] if ep["id"] == "chatgpt_trace" else None,
        }

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        ep_futures = [pool.submit(probe_ep, ep) for ep in CORE_ENDPOINTS]
        ip_meta_future = pool.submit(_probe_public_ip_meta, timeout_s)
        ip_ver_future = pool.submit(_probe_ip_versions, timeout_s)

        ep_results = [f.result() for f in ep_futures]
        public_ip = ip_meta_future.result()
        ipv4, ipv6 = ip_ver_future.result()

    trace_probe = next((e for e in ep_results if e["id"] == "chatgpt_trace"), None)
    trace_raw = (
        parse_cloudflare_trace(trace_probe["_rawBody"])
        if trace_probe and trace_probe["reachable"] and trace_probe.get("_rawBody")
        else None
    )

    endpoints = [{k: v for k, v in ep.items() if k != "_rawBody"} for ep in ep_results]

    if trace_raw:
        region_check = classify_region(trace_raw.get("loc"), trace_raw.get("colo"))
    elif public_ip.get("countryCode"):
        region_check = classify_region(public_ip.get("countryCode"), None)
    else:
        region_check = classify_region(None, None)

    ip_risk = classify_asn_risk(
        asn=public_ip.get("asn"),
        org=public_ip.get("org"),
        isp=public_ip.get("isp"),
        hosting=public_ip.get("hosting"),
        proxy=public_ip.get("proxy"),
    )

    ipv4 = ipv4 or (public_ip.get("ip") if detect_ip_version(public_ip.get("ip")) == 4 else None)
    ipv6 = ipv6 or (public_ip.get("ip") if detect_ip_version(public_ip.get("ip")) == 6 else None)
    exit_consistency = check_ip_exit_consistency(
        trace_ip=trace_raw.get("ip") if trace_raw else None,
        ipv4=ipv4,
        ipv6=ipv6,
    )

    trace_obj = (
        {
            "ip": trace_raw.get("ip"),
            "loc": trace_raw.get("loc"),
            "colo": trace_raw.get("colo"),
            "warp": trace_raw.get("warp"),
            "tls": trace_raw.get("tls"),
            "http": trace_raw.get("http"),
            "latencyMs": trace_probe.get("latencyMs") if trace_probe else None,
        }
        if trace_raw
        else None
    )

    health = compute_health_score(
        region_check=region_check,
        trace=trace_obj,
        ip_risk=ip_risk,
        exit_consistency=exit_consistency,
        endpoints=endpoints,
        pow_check=pow_check,
    )

    return {
        "version": VERSION,
        "timestamp": timestamp,
        "mode": "live",
        "trace": trace_obj,
        "regionCheck": region_check,
        "publicIp": public_ip,
        "ipRisk": ip_risk,
        "exitConsistency": exit_consistency,
        "endpoints": endpoints,
        "powCheck": pow_check,
        "health": health,
    }


def _colorizer(no_color: bool):
    def wrap(code: str):
        return lambda s: str(s) if no_color else f"\033[{code}m{s}\033[0m"

    return {
        "bold": wrap("1"),
        "dim": wrap("2"),
        "red": wrap("31"),
        "green": wrap("32"),
        "yellow": wrap("33"),
        "cyan": wrap("36"),
    }


def _render_vat(vat: Dict[str, Any], c: Dict[str, Any]) -> None:
    unit_str = f"¥{vat['unitPrice']:.2f}"
    gross_str = f"¥{vat['grossTotal']:.2f}"
    deduct_str = f"-¥{vat['deductibleVatTotal']:.2f}"
    net_str = f"¥{vat['netExTaxTotal']:.2f}"
    print("")
    print(c["bold"](c["cyan"]("================================================================")))
    print(c["bold"](c["cyan"](f"  Enterprise VAT Net-Cost Estimator (v{VERSION})")))
    print(c["bold"](c["cyan"]("================================================================")))
    print(f"  Seats:                    {c['bold'](vat['seats'])}")
    print(f"  Tax-Inclusive Unit Price: {c['bold'](unit_str)}")
    print(f"  VAT Special Invoice Rate: {c['bold'](vat['taxRatePercent'])}")
    print(c["dim"]("  --------------------------------------------------------------"))
    print(f"  Gross Total (含税总额):      {c['bold'](gross_str)}")
    print(f"  Deductible Input VAT (进项): {c['green'](deduct_str)} (¥{vat['vatPerSeat']:.2f} / seat)")
    print(f"  Net Cost Ex-Tax (实际成本):  {c['bold'](c['green'](net_str))} (¥{vat['effectiveUnitNetCost']:.2f} / seat)")
    if vat.get("normalComparison"):
        nc = vat["normalComparison"]
        print(c["dim"]("  --------------------------------------------------------------"))
        print(f"  Normal Invoice Total:       ¥{nc['normalGrossTotal']:.2f} (¥{nc['normalUnitPrice']:.2f} / seat)")
        print(f"  Comparison:                 {c['yellow'](nc['recommendation'])}")
    print(c["dim"]("  --------------------------------------------------------------"))
    print(f"  {c['dim'](vat['referenceNote'])}")
    print(f"  {c['dim'](vat['disclaimer'])}")
    print(f"  {c['dim']('Enterprise billing & VAT docs: https://payforgpt.com/qiye-caigou')}")
    print("")


def _render_dashboard(report: Dict[str, Any], c: Dict[str, Any]) -> None:
    health = report["health"]
    score = health["score"]
    grade_color = c["green"] if score >= 85 else c["cyan"] if score >= 70 else c["yellow"] if score >= 50 else c["red"]
    filled = round(score / 5)
    bar = grade_color("█" * filled + "░" * max(0, 20 - filled))
    score_str = f"{score}/100"
    grade_str = f"Grade {health['grade']}"
    mode_str = f"mode={report['mode']}"

    print("")
    print(c["bold"](c["cyan"]("================================================================")))
    print(c["bold"](c["cyan"](f"  ChatGPT / Codex / Gemini Env & PoW Doctor  v{report['version']}")))
    print(c["bold"](c["cyan"]("================================================================")))
    print(f"  Health Score: {grade_color(c['bold'](score_str))}  [{grade_color(c['bold'](grade_str))}]  {grade_color(health['status'])}")
    print(f"  Meter:        [{bar}]  {c['dim'](mode_str)}")
    print("")

    if report["mode"] == "live":
        print(c["bold"]("  [1] Cloudflare Edge Trace (chatgpt.com/cdn-cgi/trace)"))
        trace = report["trace"]
        rc = report["regionCheck"]
        if trace:
            reg_badge = (
                c["green"]("SUPPORTED")
                if rc["status"] == "supported"
                else c["red"]("UNSUPPORTED")
                if rc["status"] == "unsupported"
                else c["yellow"]("UNKNOWN")
            )
            print(f"      Exit IP: {c['bold'](trace.get('ip') or 'N/A')}   Region: {c['bold'](trace.get('loc') or 'N/A')} ({reg_badge})   Edge PoP: {c['bold'](trace.get('colo') or 'N/A')}")
            print(f"      WARP: {trace.get('warp') or 'N/A'}   TLS: {trace.get('tls') or 'N/A'}   HTTP: {trace.get('http') or 'N/A'}   Latency: {trace.get('latencyMs')}ms")
            print(f"      Note: {rc['summary']}")
        else:
            print(f"      {c['red']('Unavailable')} — Could not fetch https://chatgpt.com/cdn-cgi/trace")
        print("")

        print(c["bold"]("  [2] Public IP / ASN / Datacenter Heuristics"))
        pip = report["publicIp"]
        ip_risk = report["ipRisk"]
        if pip and pip.get("ip"):
            risk_badge = (
                c["red"]("DATACENTER / SHARED VPN RISK")
                if ip_risk["type"] == "datacenter"
                else c["green"]("RESIDENTIAL / ISP-LIKE")
                if ip_risk["type"] == "residential_isp"
                else c["yellow"]("UNKNOWN")
            )
            loc_str = f"{pip.get('countryCode') or '?'}{', ' + pip['city'] if pip.get('city') else ''}"
            print(f"      Public IP: {c['bold'](pip['ip'])} ({loc_str})  via {pip.get('provider')}")
            print(f"      ASN / Org: {c['bold'](pip.get('asn') or 'N/A')} — {pip.get('org') or pip.get('isp') or 'N/A'}  [{risk_badge}]")
            print(f"      Note:      {ip_risk['summary']}")
        else:
            print(f"      {c['yellow']('Skipped / Unavailable')} — {(pip or {}).get('error') or 'Public IP API unreachable'}")

        ec = report["exitConsistency"]
        if ec:
            ec_badge = (
                c["green"]("CONSISTENT")
                if ec["status"] == "consistent"
                else c["cyan"]("IPV6 CONSISTENT")
                if ec["status"] == "ipv6_preferred_consistent"
                else c["red"]("SPLIT-TUNNEL MISMATCH")
                if ec["status"] == "mismatch"
                else c["yellow"]("UNKNOWN")
            )
            print(f"      IPv4/IPv6: [{ec_badge}] IPv4={ec.get('ipv4') or 'N/A'} | IPv6={ec.get('ipv6') or 'N/A'}")
        print("")

        print(c["bold"]("  [3] Core AI Endpoint Reachability & Latency"))
        for ep in report["endpoints"]:
            tag = (
                c["green"](" OK ")
                if ep["state"] == "ok"
                else c["yellow"]("SLOW")
                if ep["state"] == "slow"
                else c["red"]("BLCK")
                if ep["state"] == "blocked"
                else c["red"]("FAIL")
            )
            detail = (
                f"HTTP {ep['status']} ({ep['latencyMs']}ms)"
                if ep["reachable"]
                else f"{ep.get('error') or 'Unreachable'} ({ep['latencyMs']}ms)"
            )
            print(f"      [{tag}] {ep['label']:<30} {detail}")
        print("")

    print(c["bold"]("  [4] Sentinel PoW Difficulty Interpreter"))
    pc = report["powCheck"]
    if pc:
        p_color = c["green"] if pc["severity"] == "clean" else c["yellow"] if pc["severity"] == "mild" else c["red"]
        print(f"      Input: {c['bold'](pc['raw'])} -> Normalized: {c['bold'](pc.get('normalizedHex') or 'N/A')}   Tier: {p_color(c['bold'](pc['tier']))}")
        print(f"      Note:  {pc['summary']}")
    else:
        print(f"      {c['dim']('Not provided. Pass --pow <hex> (e.g. --pow 000002) using proofofwork.difficulty from DevTools.')}")
    print("")

    if health["deductions"]:
        print(c["bold"]("  [5] Score Deductions"))
        for d in health["deductions"]:
            pts_str = f"-{d['points']:>2}"
            print(f"      {c['red'](pts_str)}  {d['reason']}")
        print("")

    print(c["bold"]("  [6] Actionable Fix Checklist"))
    for idx, fix in enumerate(health["fixes"], start=1):
        print(f"      {idx}. {fix}")
    print("")
    print(c["dim"]("  Online PoW & 6-Dimension Web Checkers: https://payforgpt.com/tools/jiangzhi-check"))
    print("")


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        prog="chatgpt_doctor.py",
        description="Diagnose ChatGPT / Codex / Gemini PoW degradation, IP/ASN risk, region blocks & latency.",
    )
    parser.add_argument("--pow", dest="pow_hex", default=None, help="Sentinel PoW hex difficulty (e.g. 000032, 000008, 000002, 000000)")
    parser.add_argument("--timeout", type=int, default=5000, help="Network probe timeout in ms (default: 5000)")
    parser.add_argument("--offline", action="store_true", help="Skip live network probes (instant offline mode)")
    parser.add_argument("--json", action="store_true", help="Output machine-readable JSON")
    parser.add_argument("--no-color", action="store_true", help="Disable ANSI colors")
    parser.add_argument("--vat-calc", action="store_true", help="Run China Enterprise VAT Net-Cost Estimator")
    parser.add_argument("--seats", type=float, default=5, help="Seats count for --vat-calc (default: 5)")
    parser.add_argument("--unit-price", type=float, default=1520, help="Tax-inclusive unit price in RMB (default: 1520)")
    parser.add_argument("--tax-rate", type=float, default=0.03, help="VAT special invoice rate (default: 0.03, small-scale/micro-enterprise VAT special invoice)")
    parser.add_argument("--normal-unit-price", type=float, default=None, help="Optional normal-invoice unit price for comparison")
    parser.add_argument("-v", "--version", action="version", version=VERSION)

    args = parser.parse_args(argv)
    no_color = args.no_color or bool(os.environ.get("NO_COLOR")) or not sys.stdout.isatty()
    c = _colorizer(no_color)

    if args.timeout < 200:
        print("Error: --timeout must be >= 200", file=sys.stderr)
        return 1

    if args.vat_calc:
        try:
            vat = calculate_vat_net_cost(
                seats=args.seats,
                unit_price=args.unit_price,
                tax_rate=args.tax_rate,
                normal_unit_price=args.normal_unit_price,
            )
        except ValueError as err:
            print(f"Error: {err}", file=sys.stderr)
            return 1
        if args.json:
            print(json.dumps({"version": VERSION, "mode": "vat-calc", "vat": vat}, indent=2, ensure_ascii=False))
        else:
            _render_vat(vat, c)
        return 0

    report = run_diagnostics(timeout_ms=args.timeout, pow_hex=args.pow_hex, offline=args.offline)
    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
    else:
        _render_dashboard(report, c)

    if report["powCheck"] and not report["powCheck"]["valid"]:
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
