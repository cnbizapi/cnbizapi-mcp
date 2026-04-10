import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { createServer, IncomingMessage, ServerResponse } from "http";
import { randomUUID } from "crypto";
import { config } from "../config";
import { odeta } from "../services/odeta";

// ===== 注册全部12个Tool =====
function registerTools(server: McpServer) {

  // --- 免费层 (3个) ---
  server.tool(
    "search_company",
    "Fuzzy search Chinese companies by keyword. 企业模糊搜索。Returns matched company list.",
    { keyword: z.string().min(2).describe("Company name keyword (Chinese or English). 企业名称关键词（至少2字）"), limit: z.number().optional().default(20).describe("Max results, default 20") },
    async ({ keyword, limit }) => {
      const data = await odeta.searchCompany(keyword, limit);
      return { content: [{ type: "text" as const, text: JSON.stringify({ success: true, count: data.length, data }, null, 2) }] };
    }
  );

  server.tool(
    "get_company_basic",
    "Get basic registration info of a Chinese company (30+ fields: name, legal rep, status, capital, address, industry, etc). 查询企业基本工商信息",
    { q: z.string().min(1).describe("Company name, USCC (统一信用代码), or registration number") },
    async ({ q }) => {
      const data = await odeta.getCompanyBasic(q);
      if (!data) return { content: [{ type: "text" as const, text: '{"success":false,"error":"Company not found / 未找到该企业"}' }] };
      return { content: [{ type: "text" as const, text: JSON.stringify({ success: true, data }, null, 2) }] };
    }
  );

  server.tool(
    "verify_company",
    "Verify if company name matches USCC (2-element verification). 企业二要素验证",
    { name: z.string().describe("Company name. 企业名称"), uscc: z.string().describe("USCC / 统一社会信用代码") },
    async ({ name, uscc }) => {
      const data = await odeta.verifyCompany(name, uscc);
      return { content: [{ type: "text" as const, text: JSON.stringify({ success: true, data }, null, 2) }] };
    }
  );

  // --- 付费层 (8个标准查询) ---
  const paidTools: Array<{ name: string; desc: string; credits: number; fn: (q: string) => Promise<any> }> = [
    { name: "get_shareholders", desc: "Query shareholder info: name, type, capital, ratio. 查询股东信息 (1 credit)", credits: 1, fn: q => odeta.getShareholders(q) },
    { name: "get_executives", desc: "Query executives/key personnel: name, position, education. 查询高管信息 (1 credit)", credits: 1, fn: q => odeta.getExecutives(q) },
    { name: "get_investments", desc: "Query outbound investments from annual reports. 查询对外投资 (1 credit)", credits: 1, fn: q => odeta.getInvestments(q) },
    { name: "get_legal_risks", desc: "Query legal risks: abnormal operations, serious illegals, punishments, judicial assistance. 查询法律风险：经营异常、严重违法、行政处罚、司法协助 (4 credits)", credits: 4, fn: q => odeta.getLegalRisks(q) },
    { name: "get_ip_pledge", desc: "Query intellectual property pledge info. 查询知识产权出质信息 (2 credits)", credits: 2, fn: q => odeta.getIpPledge(q) },
    { name: "get_annual_report", desc: "Query annual report data: revenue, assets, liabilities, profit, tax, employees, insurance. 查询年报数据 (4 credits)", credits: 4, fn: q => odeta.getAnnualReport(q) },
    { name: "get_branches", desc: "Query branch offices. 查询分支机构 (1 credit)", credits: 1, fn: q => odeta.getBranches(q) },
    { name: "get_changes", desc: "Query business change records: type, before/after content, date. 查询工商变更记录 (1 credit)", credits: 1, fn: q => odeta.getChanges(q) },
  ];

  for (const tool of paidTools) {
    server.tool(
      tool.name,
      tool.desc,
      { q: z.string().min(1).describe("Company name, USCC, or registration number. 企业名称/统一信用代码/注册号") },
      async ({ q }) => {
        const data = await tool.fn(q);
        if (!data) return { content: [{ type: "text" as const, text: '{"success":false,"error":"Company not found / 未找到该企业"}' }] };
        return { content: [{ type: "text" as const, text: JSON.stringify({ success: true, credits_used: tool.credits, data }, null, 2) }] };
      }
    );
  }

  // --- 全量画像 (1个) ---
  server.tool(
    "get_company_full",
    "Get FULL company profile: ALL data combined (basic + shareholders + executives + investments + legal risks + IP pledge + annual report + branches + changes). 企业全量画像 (8 credits)",
    { q: z.string().min(1).describe("Company name, USCC, or registration number") },
    async ({ q }) => {
      const data = await odeta.getCompanyFull(q);
      if (!data) return { content: [{ type: "text" as const, text: '{"success":false,"error":"Company not found / 未找到该企业"}' }] };
      return { content: [{ type: "text" as const, text: JSON.stringify({ success: true, credits_used: 8, data }, null, 2) }] };
    }
  );
}

// ===== 创建带Tool的McpServer =====
function createMcpServerInstance(): McpServer {
  const server = new McpServer(
    { name: "cnbizapi", version: "1.0.0" },
    {
      capabilities: { tools: {} },
      instructions: "ChinaBiz MCP - China Business Intelligence API (cnbizapi.com). Query any Chinese company's registration, shareholders, executives, legal risks, annual reports, and more. Data updated daily from official government registries. 中国企业商业智能查询，数据每日更新。",
    }
  );
  registerTools(server);
  return server;
}

// ===== 启动 MCP HTTP Server =====
export async function startMcpServer() {
  const transports = new Map<string, { transport: StreamableHTTPServerTransport; server: McpServer }>();

  const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

    // CORS
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, Mcp-Session-Id");
    res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");
    if (req.method === "OPTIONS") { res.writeHead(200); res.end(); return; }

    // 健康检查
    if ((url.pathname === "/" || url.pathname === "/health") && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        name: "ChinaBiz MCP Server", version: "1.0.0", protocol: "MCP Streamable HTTP",
        domain: "cnbizapi.com", tools: 12, sessions: transports.size, status: "running",
      }));
      return;
    }

    // MCP 端点
    if (url.pathname === "/mcp") {
      try {
        const sessionId = req.headers["mcp-session-id"] as string | undefined;

        if (req.method === "POST") {
          let body = "";
          for await (const chunk of req) body += chunk;
          let parsed: any;
          try { parsed = JSON.parse(body); } catch { res.writeHead(400); res.end('{"error":"Invalid JSON"}'); return; }

          if (!sessionId || !transports.has(sessionId)) {
            // 新连接：创建新的server+transport
            const mcpServer = createMcpServerInstance();
            const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: () => `cnbiz_${randomUUID()}` });
            transport.onclose = () => { if (transport.sessionId) transports.delete(transport.sessionId); };
            await mcpServer.connect(transport);
            await transport.handleRequest(req, res, parsed);
            if (transport.sessionId) transports.set(transport.sessionId, { transport, server: mcpServer });
            return;
          }

          // 已有session
          await transports.get(sessionId)!.transport.handleRequest(req, res, parsed);
          return;
        }

        if (req.method === "GET") {
          if (sessionId && transports.has(sessionId)) {
            await transports.get(sessionId)!.transport.handleRequest(req, res);
            return;
          }
          res.writeHead(400); res.end('{"error":"Mcp-Session-Id header required"}');
          return;
        }

        if (req.method === "DELETE") {
          if (sessionId && transports.has(sessionId)) {
            const entry = transports.get(sessionId)!;
            await entry.transport.handleRequest(req, res);
            await entry.server.close();
            transports.delete(sessionId);
            return;
          }
          res.writeHead(404); res.end('{"error":"Session not found"}');
          return;
        }
      } catch (err: any) {
        console.error("MCP error:", err);
        if (!res.headersSent) { res.writeHead(500); res.end(JSON.stringify({ error: err.message })); }
        return;
      }
    }

    res.writeHead(404); res.end('{"error":"Not found. MCP endpoint is /mcp"}');
  });

  const port = config.mcpPort;
  httpServer.listen(port, "0.0.0.0", () => {
    console.log(`
╔══════════════════════════════════════════════════╗
║        ChinaBiz MCP Server v1.0                  ║
║        cnbizapi.com                              ║
╠══════════════════════════════════════════════════╣
║  MCP:    http://0.0.0.0:${port}/mcp                   ║
║  Health: http://0.0.0.0:${port}/                       ║
║  Tools:  12 (3 free + 9 paid)                    ║
╚══════════════════════════════════════════════════╝

Claude Code config:
{
  "mcpServers": {
    "cnbizapi": {
      "url": "http://localhost:${port}/mcp"
    }
  }
}
`);
  });

  return httpServer;
}

// 独立运行
const isDirectRun = require.main === module || process.argv[1]?.endsWith("mcp/server.ts");
if (isDirectRun) { startMcpServer().catch(console.error); }
