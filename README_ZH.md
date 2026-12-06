<div align="center">

# chatgpt-env-pow-doctor

**零依赖 CLI、浏览器只读脚本与 AI Agent Skill：一键诊断 ChatGPT / Codex / Gemini 降智（高 PoW 难度）、机房 IP/ASN 风险、CN/HK/MO 地区受限、IPv4/IPv6 分流错配与节点延迟。**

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
  <a href="README.md">English</a> | <strong>简体中文</strong> | <a href="README_ZH-TW.md">繁體中文</a>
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

## 解决什么痛点？

日常使用 ChatGPT、Codex 或 Gemini 时，如果遇到**回答明显变笨（“降智”）**、联网/画布/工具突然消失、Cloudflare 无限验证或绑卡支付失败，90% 以上都源于以下 5 类可量化排查的网络与环境信号：

1. **出口地区不受支持**：`CN`、`HK`、`MO`、`RU`、`BY`、`IR`、`KP` 等，或 Cloudflare 边缘节点异常落到 `HKG` / `MFM`。
2. **高风险机房 / 共享机场 ASN**：如 DigitalOcean、Vultr、Hetzner、OVH、AWS、阿里云、腾讯云等公有云/VPS 出口，极易触发 OpenAI Sentinel 严风控。
3. **IPv4 / IPv6 分流错配**：ChatGPT 走了 IPv6（或直连出口），而普通流量走 IPv4 代理，导致 Cloudflare 判定跨区异常。
4. **Sentinel PoW 难度过高**：`proofofwork.difficulty` 降到 `000008`、`000002` 甚至 `000000`，是触发降智与高频质询的典型信号。
5. **核心端点延迟过高或 HTTP 403/451 拦截**：涵盖 `chatgpt.com`、`api.openai.com`、`auth.openai.com` 与 `gemini.google.com`。

`chatgpt-env-pow-doctor` 提供 **零第三方依赖** 的 Node.js CLI、Python 3 CLI、浏览器控制台只读脚本和标准 AI Agent Skill，一条命令出体检分（0–100）与修复清单。

---

## 快速开始

### 1. Node.js CLI（>= 18，零依赖）

```bash
# 免克隆直接通过 npx 运行
npx github:siuserxiaowei/chatgpt-env-pow-doctor

# 或克隆到本地运行
git clone https://github.com/siuserxiaowei/chatgpt-env-pow-doctor.git
cd chatgpt-env-pow-doctor
node ./bin/chatgpt-doctor.mjs

# 传入 Chrome DevTools 中看到的 Sentinel PoW 十六进制难度值
node ./bin/chatgpt-doctor.mjs --pow 000002

# 离线秒测 PoW 难度并输出 JSON（适合脚本、CI 或 AI Agent 解析）
node ./bin/chatgpt-doctor.mjs --offline --pow 000002 --json

# 企业采购 6% 增值税专票净成本测算器（对比普票与一般纳税人专票抵扣）
node ./bin/chatgpt-doctor.mjs --vat-calc --seats 5 --unit-price 1520 --tax-rate 0.06
```

### 2. Python 3 CLI（>= 3.9，仅标准库）

```bash
# 完整实时环境体检
python3 ./python/chatgpt_doctor.py

# 结合 PoW 难度与自定义超时
python3 ./python/chatgpt_doctor.py --pow 000008 --timeout 4000

# 输出机器可读 JSON
python3 ./python/chatgpt_doctor.py --json

# 企业 6% 专票进项抵扣净成本测算
python3 ./python/chatgpt_doctor.py --vat-calc --seats 5 --unit-price 1520 --tax-rate 0.06
```

### 3. 浏览器控制台只读检测脚本（免装插件）

如果你的浏览器使用了独立代理插件或 PAC 分流规则（与终端代理不同）：

1. 打开 `https://chatgpt.com`，按 `F12`（macOS 为 `Cmd+Option+I`）进入 **Console（控制台）**。
2. 粘贴 [`browser/pow-inspector.js`](browser/pow-inspector.js) 并回车。
3. 脚本会在本地检测同源 `/cdn-cgi/trace`、浏览器时区与出口地区差异、`navigator.webdriver` 与 WebRTC 提示，并给出 DevTools 查看 `proofofwork.difficulty` 的完整步骤。

> **安全与隐私承诺**：该脚本纯本地只读运行，**绝不读取** Cookie、`localStorage`、`sessionStorage`、`Authorization` 头或任何登录令牌，也**不向任何第三方服务器发送数据**。

### 4. 作为 AI Agent Skill 安装（Claude Code / Codex / OpenClaw / Antigravity）

仓库内置标准 Skill 描述文件 [`skills/chatgpt-env-pow-doctor/SKILL.md`](skills/chatgpt-env-pow-doctor/SKILL.md)：

```bash
mkdir -p ~/.agents/skills
cp -R skills/chatgpt-env-pow-doctor ~/.agents/skills/chatgpt-env-pow-doctor
```

安装后，当你在 Claude Code / Codex / Antigravity 中询问「为什么我的 ChatGPT/Codex 降智或被墙了」，Agent 可直接调用 `--json` 输出并给出精准排错方案。

---

## 🌐 免费在线网页工具与项目赞助说明

不想敲命令行、或者希望一键在浏览器可视化自检？本项目由 **PayForGPT** 维护并提供以下免费、免登录的在线配套工具：

| 免费在线工具 / 资源 | 适用场景 | 直达链接 |
| :--- | :--- | :--- |
| **ChatGPT PoW 降智在线检测器（简/繁/EN）** | 可视化解析 `proofofwork.difficulty` 风险等级、5 道探针题与一键导出 PNG 体检卡 | [payforgpt.com/tools/jiangzhi-check](https://payforgpt.com/tools/jiangzhi-check) |
| **AI 账号 6 维环境在线体检（简/繁/EN）** | 浏览器一键排查地区/ASN、时区语言一致性、ChatGPT/Codex/Claude/Gemini 可用性与 PNG 体检卡 | [payforgpt.com/tools/env-check](https://payforgpt.com/tools/env-check) |
| **ChatGPT / Claude / Gemini 选型与 API 回本计算器** | 30 秒跨平台套餐推荐 + 包月订阅 vs API 按量回本测算，支持导出 PNG 对比卡 | [payforgpt.com/tools/ai-plan-selector](https://payforgpt.com/tools/ai-plan-selector) |
| **AI 回答通用格式清洗（ChatGPT/DeepSeek/Word）** | 一键去除 DeepSeek `<think>` 思考过程与引用角标，保护 `$a*b*c$` 公式，直贴 Word/公众号 | [payforgpt.com/tools/chatgpt-markdown](https://payforgpt.com/tools/chatgpt-markdown) |
| **港澳 ChatGPT 港币比价与拒付排查** | 香港/澳门信用卡拒付排障与多渠道价格对比 | [payforgpt.com/zh-hant/price](https://payforgpt.com/zh-hant/price) |
| **跨境税费与 6% 专票成本对比器** | 对比 0 加价数电普票与 6% 专票进项抵扣后的真实税后成本 | [payforgpt.com/tools/cross-border-tax-compare](https://payforgpt.com/tools/cross-border-tax-compare) |
| **企业与高校团队采购 / 合规开票** | 支持支付宝与对公转账 + 大陆增值税发票（含已核实 B2B 档位：`ChatGPT 20x 满 5 套起 ¥1,520/套含 6% 专票`） | [payforgpt.com/qiye-caigou](https://payforgpt.com/qiye-caigou) · [繁體專區](https://payforgpt.com/zh-hant) |

> **透明免责声明**：PayForGPT 为独立第三方服务商，与 OpenAI、Google、Anthropic 无任何隶属或官方合作关系。支付与开票支持支付宝、对公转账及中国大陆增值税发票（普票 / 6% 专票）。售后退款按明确口径执行：`充值失败全额退款`；Gemini 土耳其区档位为 `质保订阅，非违规掉订阅按剩余天数按比例退款，封号不换`。

---

## Sentinel PoW 难度值速查表

在 Chrome DevTools 中打开 **Network** -> 过滤 `chat-requirements` -> 点击最新的 `sentinel/chat-requirements` -> 在 **Response** 中找到 `proofofwork.difficulty`（**十六进制数值越小，算力难度越高，降智风险越大**）：

| 难度值（`proofofwork.difficulty`） | 风险等级 | 含义与建议动作 |
| :--- | :--- | :--- |
| `000032` 及以上（如 `00003a`、`000100`） | **Clean（纯净）** | 正常低风控会话，模型路由与工具调用正常。 |
| `000008` – `000031` | **Mild Scrutiny（轻度审查）** | 共享代理或 IP 信誉略有下降，建议更换更干净的家宽/ISP 出口。 |
| `000002` – `000007` | **High PoW Degradation Risk（高降智风险）** | 极易触发 ChatGPT “降智”、工具/联网消失或模型静默降级。请立即远离机房 VPS/万人骑机场，并检查 IPv4/IPv6 一致性。 |
| `000000` – `000001` | **Severe Risk（极高风险）** | 极端风控状态，易出现 Cloudflare 死循环或会话拦截。请立即切换干净出口并用新浏览器配置重新验证。 |

---

## 本地运行单元测试

```bash
# Node.js 内置 node:test 单元测试
npm test

# Python 内置 unittest 单元测试
python3 -m unittest discover -s tests -p "test_*.py" -v
```

---

## Star 趋势

<a href="https://www.star-history.com/#siuserxiaowei/chatgpt-env-pow-doctor&Date">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=siuserxiaowei/chatgpt-env-pow-doctor&type=Date&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=siuserxiaowei/chatgpt-env-pow-doctor&type=Date" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=siuserxiaowei/chatgpt-env-pow-doctor&type=Date" />
 </picture>
</a>

---

## 相关开源指南与配套项目

- [hk-macau-chatgpt-guide-2026](https://github.com/siuserxiaowei/hk-macau-chatgpt-guide-2026) — 2026 香港及澳門 ChatGPT Plus / Pro (5x/20x) 信用卡拒付排查、港幣比價與大灣區企業開票對接指南
- [chatgpt-china-invoice-reimbursement-guide](https://github.com/siuserxiaowei/chatgpt-china-invoice-reimbursement-guide) — 2026 国内企业与高校科研 ChatGPT 采购报销与合规开票自查手册（含数电普票/6%专票口径与模板）
- [chatgpt-china-enterprise-reimbursement-kit](https://github.com/siuserxiaowei/chatgpt-china-enterprise-reimbursement-kit) — 2026 国内企业与高校采购 ChatGPT/Gemini 报销模板、OA 附言、会计分录与 6% 专票实操开源工具箱
- [payforgpt-env-pow-checker](https://github.com/siuserxiaowei/payforgpt-env-pow-checker) — 配套纯本地双语（简体/繁體港澳）Chrome 扩展，一键查看出口地区与 PoW 难度
- [ChatGPT 代充与 Codex 充值（PayForGPT 官网）](https://payforgpt.com/) · [ChatGPT 国内开票中心（普票 0 加点 / 6% 专票）](https://payforgpt.com/invoices) · [关于 PayForGPT](https://payforgpt.com/about)

## License

[MIT](LICENSE)
