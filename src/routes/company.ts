import { FastifyInstance } from "fastify";
import { odeta } from "../services/odeta";
import { authMiddleware, creditCheck, deductAndLog } from "../middleware/auth";
import { appDb } from "../services/appDb";
import { config } from "../config";

// Tool定义：名称、credit消耗、描述
export const TOOLS = {
  search_company:    { credits: 0, desc: "Fuzzy search Chinese companies / 企业模糊搜索" },
  get_company_basic: { credits: 0, desc: "Get basic company info / 企业基本工商信息" },
  verify_company:    { credits: 0, desc: "2-element verification / 企业二要素验证" },
  get_shareholders:  { credits: 1, desc: "Query shareholders / 查询股东信息" },
  get_executives:    { credits: 1, desc: "Query executives / 查询高管信息" },
  get_investments:   { credits: 1, desc: "Query outbound investments / 查询对外投资" },
  get_legal_risks:   { credits: 4, desc: "Query legal risks / 查询法律风险" },
  get_ip_pledge:     { credits: 2, desc: "Query IP pledge info / 查询知识产权出质" },
  get_annual_report: { credits: 4, desc: "Query annual report / 查询年报数据" },
  get_branches:      { credits: 1, desc: "Query branches / 查询分支机构" },
  get_changes:       { credits: 1, desc: "Query change records / 查询变更记录" },
  get_company_full:  { credits: 8, desc: "Full company profile / 企业全量画像" },
};

function makeResponse(data: any, user: any, creditsUsed: number) {
  const quota = appDb.checkFreeQuota(user.id);
  return {
    success: true,
    data,
    meta: {
      credits_used: creditsUsed,
      credits_remaining: appDb.getCredits(user.id),
      free_remaining: quota.remaining,
      data_source: "odeta",
      data_updated_at: new Date().toISOString(),
    },
  };
}

export async function companyRoutes(app: FastifyInstance) {
  // 所有路由都需要认证
  app.addHook("preHandler", authMiddleware);

  // ===== 免费层 =====

  // 1. search_company - 企业模糊搜索
  app.get("/v1/company/search", {
    preHandler: creditCheck(0),
  }, async (request, reply) => {
    const { keyword, limit } = request.query as { keyword?: string; limit?: string };
    if (!keyword || keyword.length < 2) {
      return reply.status(400).send({ success: false, error: "keyword is required (min 2 chars) / 关键词至少2个字符" });
    }
    const data = await odeta.searchCompany(keyword, parseInt(limit || "20"));
    deductAndLog("search_company", 0)((request as any).user, keyword);
    return makeResponse(data, (request as any).user, 0);
  });

  // 2. get_company_basic - 企业基本信息
  app.get("/v1/company/basic", {
    preHandler: creditCheck(0),
  }, async (request, reply) => {
    const { q } = request.query as { q?: string };
    if (!q) return reply.status(400).send({ success: false, error: "q is required (company name or USCC) / 请提供企业名称或统一信用代码" });
    const data = await odeta.getCompanyBasic(q);
    if (!data) return reply.status(404).send({ success: false, error: "Company not found / 未找到该企业" });
    deductAndLog("get_company_basic", 0)((request as any).user, q);
    return makeResponse(data, (request as any).user, 0);
  });

  // 3. verify_company - 二要素验证
  app.get("/v1/company/verify", {
    preHandler: creditCheck(0),
  }, async (request, reply) => {
    const { name, uscc } = request.query as { name?: string; uscc?: string };
    if (!name || !uscc) return reply.status(400).send({ success: false, error: "name and uscc are both required / 企业名称和统一信用代码均为必填" });
    const data = await odeta.verifyCompany(name, uscc);
    deductAndLog("verify_company", 0)((request as any).user, `${name}|${uscc}`);
    return makeResponse(data, (request as any).user, 0);
  });

  // ===== 付费层 =====

  // 4. get_shareholders
  app.get("/v1/company/shareholders", { preHandler: creditCheck(1) }, async (request, reply) => {
    const { q } = request.query as { q?: string };
    if (!q) return reply.status(400).send({ success: false, error: "q is required" });
    const data = await odeta.getShareholders(q);
    if (!data) return reply.status(404).send({ success: false, error: "Company not found" });
    deductAndLog("get_shareholders", 1)((request as any).user, q);
    return makeResponse(data, (request as any).user, 1);
  });

  // 5. get_executives
  app.get("/v1/company/executives", { preHandler: creditCheck(1) }, async (request, reply) => {
    const { q } = request.query as { q?: string };
    if (!q) return reply.status(400).send({ success: false, error: "q is required" });
    const data = await odeta.getExecutives(q);
    if (!data) return reply.status(404).send({ success: false, error: "Company not found" });
    deductAndLog("get_executives", 1)((request as any).user, q);
    return makeResponse(data, (request as any).user, 1);
  });

  // 6. get_investments
  app.get("/v1/company/investments", { preHandler: creditCheck(1) }, async (request, reply) => {
    const { q } = request.query as { q?: string };
    if (!q) return reply.status(400).send({ success: false, error: "q is required" });
    const data = await odeta.getInvestments(q);
    if (!data) return reply.status(404).send({ success: false, error: "Company not found" });
    deductAndLog("get_investments", 1)((request as any).user, q);
    return makeResponse(data, (request as any).user, 1);
  });

  // 7. get_legal_risks
  app.get("/v1/company/legal-risks", { preHandler: creditCheck(4) }, async (request, reply) => {
    const { q } = request.query as { q?: string };
    if (!q) return reply.status(400).send({ success: false, error: "q is required" });
    const data = await odeta.getLegalRisks(q);
    if (!data) return reply.status(404).send({ success: false, error: "Company not found" });
    deductAndLog("get_legal_risks", 4)((request as any).user, q);
    return makeResponse(data, (request as any).user, 4);
  });

  // 8. get_ip_pledge
  app.get("/v1/company/ip-pledge", { preHandler: creditCheck(2) }, async (request, reply) => {
    const { q } = request.query as { q?: string };
    if (!q) return reply.status(400).send({ success: false, error: "q is required" });
    const data = await odeta.getIpPledge(q);
    if (!data) return reply.status(404).send({ success: false, error: "Company not found" });
    deductAndLog("get_ip_pledge", 2)((request as any).user, q);
    return makeResponse(data, (request as any).user, 2);
  });

  // 9. get_annual_report
  app.get("/v1/company/annual-report", { preHandler: creditCheck(4) }, async (request, reply) => {
    const { q } = request.query as { q?: string };
    if (!q) return reply.status(400).send({ success: false, error: "q is required" });
    const data = await odeta.getAnnualReport(q);
    if (!data) return reply.status(404).send({ success: false, error: "Company not found" });
    deductAndLog("get_annual_report", 4)((request as any).user, q);
    return makeResponse(data, (request as any).user, 4);
  });

  // 10. get_branches
  app.get("/v1/company/branches", { preHandler: creditCheck(1) }, async (request, reply) => {
    const { q } = request.query as { q?: string };
    if (!q) return reply.status(400).send({ success: false, error: "q is required" });
    const data = await odeta.getBranches(q);
    if (!data) return reply.status(404).send({ success: false, error: "Company not found" });
    deductAndLog("get_branches", 1)((request as any).user, q);
    return makeResponse(data, (request as any).user, 1);
  });

  // 11. get_changes
  app.get("/v1/company/changes", { preHandler: creditCheck(1) }, async (request, reply) => {
    const { q } = request.query as { q?: string };
    if (!q) return reply.status(400).send({ success: false, error: "q is required" });
    const data = await odeta.getChanges(q);
    if (!data) return reply.status(404).send({ success: false, error: "Company not found" });
    deductAndLog("get_changes", 1)((request as any).user, q);
    return makeResponse(data, (request as any).user, 1);
  });

  // 12. get_company_full - 全量画像
  app.get("/v1/company/full", { preHandler: creditCheck(8) }, async (request, reply) => {
    const { q } = request.query as { q?: string };
    if (!q) return reply.status(400).send({ success: false, error: "q is required" });
    const data = await odeta.getCompanyFull(q);
    if (!data) return reply.status(404).send({ success: false, error: "Company not found" });
    deductAndLog("get_company_full", 8)((request as any).user, q);
    return makeResponse(data, (request as any).user, 8);
  });
}
