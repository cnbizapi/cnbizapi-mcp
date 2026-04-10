import Fastify from "fastify";
import cors from "@fastify/cors";
import { config } from "./config";
import { companyRoutes, TOOLS } from "./routes/company";
import { authRoutes } from "./routes/auth";

const app = Fastify({ logger: true });

async function main() {
  // CORS
  await app.register(cors, { origin: true });

  // 公开端点：工具列表（无需认证）
  app.get("/v1/tools", async () => ({
    success: true,
    tools: Object.entries(TOOLS).map(([name, info]) => ({
      name, credits: info.credits, description: info.desc,
      tier: info.credits === 0 ? "free" : "paid",
    })),
  }));

  // 公开端点：Playground搜索（无需认证，限5条结果，防滥用用IP限流）
  const playgroundLimiter = new Map<string, { count: number; resetAt: number }>();
  app.get("/v1/playground/search", async (request, reply) => {
    const { keyword } = request.query as { keyword?: string };
    if (!keyword || keyword.length < 2) {
      return reply.status(400).send({ success: false, error: "keyword required (min 2 chars)" });
    }
    // 简单IP限流：每IP每小时50次
    const ip = request.ip || "unknown";
    const now = Date.now();
    const limit = playgroundLimiter.get(ip);
    if (limit && limit.resetAt > now && limit.count >= 50) {
      return reply.status(429).send({ success: false, error: "Playground rate limit exceeded. Register for free API key at /v1/auth/register" });
    }
    if (!limit || limit.resetAt <= now) {
      playgroundLimiter.set(ip, { count: 1, resetAt: now + 3600000 });
    } else {
      limit.count++;
    }
    const { odeta } = await import("./services/odeta");
    const data = await odeta.searchCompany(keyword, 5);
    return { success: true, count: data.length, data, note: "Playground mode — register for full access (200 free queries/month)" };
  });

  // 健康检查
  app.get("/", async () => ({
    name: "ChinaBiz MCP API",
    version: "1.0.0",
    description: "China Business Intelligence API / 中国企业商业智能API",
    domain: "cnbizapi.com",
    docs: "https://cnbizapi.com/docs",
    endpoints: {
      auth: "/v1/auth/register | /v1/auth/login | /v1/auth/me",
      tools: "/v1/tools",
      search: "/v1/company/search?keyword=腾讯",
      basic: "/v1/company/basic?q=腾讯科技(深圳)有限公司",
      verify: "/v1/company/verify?name=...&uscc=...",
      shareholders: "/v1/company/shareholders?q=...",
      executives: "/v1/company/executives?q=...",
      investments: "/v1/company/investments?q=...",
      legal_risks: "/v1/company/legal-risks?q=...",
      ip_pledge: "/v1/company/ip-pledge?q=...",
      annual_report: "/v1/company/annual-report?q=...",
      branches: "/v1/company/branches?q=...",
      changes: "/v1/company/changes?q=...",
      full: "/v1/company/full?q=...",
    },
    status: "running",
    data_source: config.odetaType === "mock" ? "mock (development)" : "odeta (production)",
  }));

  // 注册路由
  await app.register(authRoutes);
  await app.register(companyRoutes);

  // 启动REST API服务器
  await app.listen({ port: config.port, host: config.host });

  // 启动MCP Server
  const { startMcpServer } = await import("./mcp/server");
  await startMcpServer();

  console.log(`
╔══════════════════════════════════════════════════╗
║          ChinaBiz API + MCP Server v1.0          ║
║          cnbizapi.com                            ║
╠══════════════════════════════════════════════════╣
║  REST API:  http://${config.host}:${config.port}               ║
║  MCP:       http://${config.host}:${config.mcpPort}/mcp             ║
║  Data:      ${config.odetaType === "mock" ? "Mock Data (开发模式)" : "odeta MySQL (生产模式)"}           ║
║  Free Quota: ${config.freeMonthlyQuota} queries/month                 ║
╚══════════════════════════════════════════════════╝

Quick test:
  1. Register:  curl -X POST http://localhost:${config.port}/v1/auth/register -H "Content-Type: application/json" -d '{"email":"test@example.com","password":"123456"}'
  2. Search:    curl -H "Authorization: Bearer YOUR_API_KEY" "http://localhost:${config.port}/v1/company/search?keyword=腾讯"
  3. Basic:     curl -H "Authorization: Bearer YOUR_API_KEY" "http://localhost:${config.port}/v1/company/basic?q=91440300708461136T"
  `);
}

main().catch(console.error);
