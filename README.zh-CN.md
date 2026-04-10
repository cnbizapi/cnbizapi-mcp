# CNBizAPI — 中国企业商业智能 MCP Server

> 一个 API 调用查询任何中国企业。REST API + MCP Server，为 AI Agent 而生。

## 特性

- 🇨🇳 **7711 万 + 企业** — 覆盖全国所有注册企业
- ⚡ **MCP 原生** — Claude Code、Cursor、OpenClaw 开箱即用
- 🔄 **每日更新** — 数据同步自国家市场监督管理总局（SAMR）
- 💰 **按次计费** — 每月免费 200 次查询，之后最低$0.057/次
- 🌍 **中英双语** — 所有响应同时包含中英文字段
- 🔑 **自助注册** — 60 秒内拿到 API Key，无需联系销售

## 快速开始

### 1. 获取免费 API Key

```bash
curl -X POST https://api.cnbizapi.com/v1/auth/register \
 -H "Content-Type: application/json" \
 -d '{"email":"your@email.com","password":"your_password"}'
```

### 2. 配置 Claude Code / Cursor

```json
{
 "mcpServers": {
 "cnbizapi": {
 "url": "https://mcp.cnbizapi.com/mcp",
 "headers": {
 "Authorization": "Bearer 你的 API_KEY"
 }
 }
 }
}
```

### 3. 开始查询

对 AI 说：
- "帮我查一下腾讯科技的工商信息"
- "华为的股东有哪些？"
- "验证一下这个企业信用代码是否匹配"

## 12 个查询工具

| 工具 | 功能 | Credit 消耗 |
|------|------|-----------|
| search_company | 企业模糊搜索 | 免费 |
| get_company_basic | 基本工商信息（30+ 字段） | 免费 |
| verify_company | 二要素验证 | 免费 |
| get_shareholders | 股东信息 | 1 |
| get_executives | 高管信息 | 1 |
| get_investments | 对外投资 | 1 |
| get_legal_risks | 法律风险 | 4 |
| get_ip_pledge | 知识产权出质 | 2 |
| get_annual_report | 年报数据 | 4 |
| get_branches | 分支机构 | 1 |
| get_changes | 变更记录 | 1 |
| get_company_full | 全量画像 | 8 |

## 链接

- 🌐 官网：[cnbizapi.com](https://cnbizapi.com)
- 📖 API 文档：[api.cnbizapi.com](https://api.cnbizapi.com)
- 🔌 MCP：`https://mcp.cnbizapi.com/mcp`

## 许可证

MIT
