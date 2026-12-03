<div align="center">

# chatgpt-env-pow-doctor

**零依賴 CLI、瀏覽器唯讀腳本與 AI Agent Skill：一鍵診斷 ChatGPT / Codex / Gemini 降智（高 PoW 難度）、機房 IP/ASN 風險、香港/澳門/中國內地地區封鎖、IPv4/IPv6 分流錯配與延遲。**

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
  <a href="README.md">English</a> | <a href="README_ZH.md">简体中文</a> | <strong>繁體中文</strong>
</p>

```text
================================================================
  ChatGPT / Codex / Gemini Env & PoW Doctor  v1.0.0
================================================================
  Health Score: 65/100  [Grade C]  Degradation Risk
  Meter:        [█████████████░░░░░░░]  mode=live

  [1] Cloudflare Edge Trace (chatgpt.com/cdn-cgi/trace)
      Exit IP: 203.0.113.42   Region: TW (SUPPORTED)   Edge PoP: TPE
      WARP: off   TLS: TLSv1.3   HTTP: http/2   Latency: 118ms

  [2] Public IP / ASN / Datacenter Heuristics
      ASN / Org: AS14061 — DigitalOcean, LLC  [DATACENTER / SHARED VPN RISK]
      IPv4/IPv6: [CONSISTENT] IPv4=203.0.113.42 | IPv6=N/A

  [3] Core AI Endpoint Reachability & Latency
      [ OK ] ChatGPT Edge (cdn-cgi/trace)   HTTP 200 (118ms)
      [ OK ] OpenAI API                     HTTP 421 (164ms)
      [ OK ] OpenAI Auth                    HTTP 302 (155ms)
      [ OK ] Google Gemini                  HTTP 200 (190ms)

  [4] Sentinel PoW Difficulty Interpreter
      Input: 000002 -> Normalized: 000002   Tier: High PoW Degradation Risk
```

</div>

---

## 為什麼需要這個工具？（特別適合香港 / 澳門 / 台灣與大灣區開發者）

在香港、澳門或跨境辦公環境使用 ChatGPT、Codex 或 Gemini 時，經常會遇到「明明開了 VPN 卻依然顯示不支援該地區」、「回答品質明顯下降（降智）」、「工具/搜尋功能消失」或「信用卡付款被拒」。這幾乎都與以下 5 個可量化的底層訊號有關：

1. **出口地區不支援**：OpenAI 不支援 `HK`（香港）、`MO`（澳門）、`CN`（中國內地）等地區；若代理分流漏掉 `chatgpt.com` 或 `auth.openai.com`，Cloudflare `colo` 落到 `HKG`/`MFM` 就會直接被擋。
2. **機房 / 共享 VPN 的 ASN 風險**：DigitalOcean、Vultr、Hetzner、OVH、AWS 等高密度資料中心出口極易觸發 OpenAI Sentinel 嚴格風控。
3. **IPv4 / IPv6 分流不一致**：IPv4 走台灣/日本/美國節點，IPv6 卻從香港本地直連洩漏，導致風控分數暴增。
4. **Sentinel PoW 難度過高**：`proofofwork.difficulty` 掉到 `000008`、`000002` 甚至 `000000`，代表會話已被高度審查，極易靜默降級模型。
5. **核心 AI 端點延遲或 403/451 攔截**：同步檢測 `chatgpt.com`、`api.openai.com`、`auth.openai.com` 與 `gemini.google.com`。

`chatgpt-env-pow-doctor` 提供 **零第三方依賴** 的 Node.js CLI、Python 3 CLI、瀏覽器唯讀 Console 腳本與 AI Agent Skill，一條指令完成 0–100 環境評分與修復清單。

---

## 快速開始

### 1. Node.js CLI（>= 18，零依賴）

```bash
# 直接透過 npx 執行（免手動 clone）
npx github:siuserxiaowei/chatgpt-env-pow-doctor

# 或 clone 到本機執行
git clone https://github.com/siuserxiaowei/chatgpt-env-pow-doctor.git
cd chatgpt-env-pow-doctor
node ./bin/chatgpt-doctor.mjs

# 代入 Chrome DevTools 看到的 Sentinel PoW 十六進位難度值
node ./bin/chatgpt-doctor.mjs --pow 000002

# 離線秒查 PoW 並輸出 JSON（適合腳本 / CI / AI Agent）
node ./bin/chatgpt-doctor.mjs --offline --pow 000002 --json

# 大灣區 / 內地關聯企業 6% 增值稅專票淨成本試算
node ./bin/chatgpt-doctor.mjs --vat-calc --seats 5 --unit-price 1520 --tax-rate 0.06
```

### 2. Python 3 CLI（>= 3.9，僅內建標準庫）

```bash
python3 ./python/chatgpt_doctor.py
python3 ./python/chatgpt_doctor.py --pow 000008 --timeout 4000
python3 ./python/chatgpt_doctor.py --json
python3 ./python/chatgpt_doctor.py --vat-calc --seats 5 --unit-price 1520 --tax-rate 0.06
```

### 3. 瀏覽器 Console 唯讀檢測（免裝外掛）

若瀏覽器與終端機走不同代理規則：

1. 開啟 `https://chatgpt.com`，按 `F12`（macOS 為 `Cmd+Option+I`）切換到 **Console**。
2. 貼上 [`browser/pow-inspector.js`](browser/pow-inspector.js) 並按 Enter。
3. 腳本會在本機檢查同源 `/cdn-cgi/trace`、時區與語系提示、`navigator.webdriver` 與 WebRTC 風險，並列出讀取 `proofofwork.difficulty` 的完整步驟。

> **安全承諾**：腳本完全於瀏覽器本機唯讀執行，**絕不讀取** Cookie、`localStorage`、`sessionStorage`、`Authorization` 標頭或存取權杖，亦不傳送任何資料至第三方伺服器。

### 4. 安裝為 AI Agent Skill（Claude Code / Codex / OpenClaw / Antigravity）

```bash
mkdir -p ~/.agents/skills
cp -R skills/chatgpt-env-pow-doctor ~/.agents/skills/chatgpt-env-pow-doctor
```

---

## 🌐 免費線上網頁工具與專案贊助說明

偏好免指令的網頁介面，或需要港澳付款排查與大灣區企業合規開票資訊？本開源工具由 **PayForGPT** 維護，並提供以下免費、免登入的線上工具：

| 免費線上工具 / 資源 | 適用場景 | 連結 |
| :--- | :--- | :--- |
| **ChatGPT PoW 降智線上檢測器（繁/簡/EN）** | 視覺化解析 `proofofwork.difficulty` 風險等級、5 道探針題與一鍵匯出 PNG 卡片 | [payforgpt.com/tools/jiangzhi-check?lang=zh-hant](https://payforgpt.com/tools/jiangzhi-check?lang=zh-hant) |
| **AI 帳號 6 維環境線上體檢（繁/簡/EN）** | 瀏覽器一鍵檢查出口地區/ASN、時區語言與 ChatGPT/Claude/Gemini 支援狀態 | [payforgpt.com/tools/env-check?lang=zh-hant](https://payforgpt.com/tools/env-check?lang=zh-hant) |
| **ChatGPT / Claude / Gemini 選型與 API 回本計算器** | 30 秒跨平台套餐推薦 + 訂閱 vs API 按量回本試算 | [payforgpt.com/tools/ai-plan-selector](https://payforgpt.com/tools/ai-plan-selector) |
| **AI 回答通用格式清洗（ChatGPT/DeepSeek/Word）** | 去除 DeepSeek `<think>` 與引用標記，保護 `$a*b*c$` 公式直貼 Word | [payforgpt.com/tools/chatgpt-markdown](https://payforgpt.com/tools/chatgpt-markdown) |
| **香港 / 澳門 ChatGPT 港幣比價與拒付排查** | 港澳信用卡拒付排錯、港幣/澳門元比價參考 | [payforgpt.com/zh-hant/price](https://payforgpt.com/zh-hant/price) |
| **跨境稅費與 6% 專票成本比較器** | 比較普票與中國內地 6% 增值稅專票抵扣後的實際成本 | [payforgpt.com/tools/cross-border-tax-compare](https://payforgpt.com/tools/cross-border-tax-compare) |
| **繁體專區 & 企業團隊採購開票** | 支援支付寶、對公轉帳與中國內地增值稅發票（已核實 B2B 方案：`ChatGPT 20x 满 5 套起 ¥1,520/套含 6% 专票`） | [payforgpt.com/zh-hant](https://payforgpt.com/zh-hant) · [企業採購專區](https://payforgpt.com/qiye-caigou) |

> **透明免責聲明**：PayForGPT 為獨立第三方服務商，與 OpenAI、Google、Anthropic 無任何隸屬或官方合作關係。退款條款具明確範圍：`充值失败全额退款`；Gemini 土耳其區方案為 `质保订阅，非违规掉订阅按剩余天数按比例退款，封号不换`。

---

## Sentinel PoW 難度值對照表

於 Chrome DevTools 開啟 **Network** -> 篩選 `chat-requirements` -> 查看 `sentinel/chat-requirements` 回應中的 `proofofwork.difficulty`（**十六進位數值越小代表難度越高、降智風險越高**）：

| 難度值（`proofofwork.difficulty`） | 風險等級 | 說明與建議動作 |
| :--- | :--- | :--- |
| `000032` 或以上 | **Clean（純淨）** | 低風控會話，模型路由與工具正常。 |
| `000008` – `000031` | **Mild Scrutiny（輕度審查）** | 共享代理或 IP 信譽偏低，建議改用更乾淨的家寬 / ISP 節點（如 TW / JP / SG / US）。 |
| `000002` – `000007` | **High PoW Degradation Risk（高降智風險）** | 與 ChatGPT 降智、工具消失高度相關；請避開機房 VPS 與高擁擠共享 VPN，並排查 IPv4/IPv6 一致性。 |
| `000000` – `000001` | **Severe Risk（極高風險）** | 極端風控狀態，容易觸發 Cloudflare 無限驗證或會話阻斷；請立即更換乾淨節點。 |

---

## 本機測試

```bash
npm test
python3 -m unittest discover -s tests -p "test_*.py" -v
```

---

## Star 趨勢

<a href="https://www.star-history.com/#siuserxiaowei/chatgpt-env-pow-doctor&Date">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=siuserxiaowei/chatgpt-env-pow-doctor&type=Date&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=siuserxiaowei/chatgpt-env-pow-doctor&type=Date" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=siuserxiaowei/chatgpt-env-pow-doctor&type=Date" />
 </picture>
</a>

---

## 相關開源指南與配套工具

- [hk-macau-chatgpt-guide-2026](https://github.com/siuserxiaowei/hk-macau-chatgpt-guide-2026) — 2026 香港及澳門 ChatGPT Plus / Pro (5x/20x) 信用卡拒付排查、港幣比價、免費環境自檢與大灣區企業開票對接指南
- [chatgpt-china-invoice-reimbursement-guide](https://github.com/siuserxiaowei/chatgpt-china-invoice-reimbursement-guide) — 2026 企業與高校科研 ChatGPT 採購報銷與合規開票自查手冊
- [chatgpt-china-enterprise-reimbursement-kit](https://github.com/siuserxiaowei/chatgpt-china-enterprise-reimbursement-kit) — 企業與高校採購 ChatGPT/Gemini 報銷模板、OA 附言、會計分錄與 6% 專票實操工具箱
- [payforgpt-env-pow-checker](https://github.com/siuserxiaowei/payforgpt-env-pow-checker) — 配套純本機雙語（简体/繁體港澳）Chrome 擴充功能

## License

[MIT](LICENSE)
