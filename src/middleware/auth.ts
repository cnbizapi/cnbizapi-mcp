import { FastifyRequest, FastifyReply } from "fastify";
import { appDb } from "../services/appDb";

export async function authMiddleware(request: FastifyRequest, reply: FastifyReply) {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return reply.status(401).send({ success: false, error: "Missing or invalid Authorization header. Use: Bearer YOUR_API_KEY" });
  }
  const apiKey = authHeader.slice(7);
  const user = appDb.getUserByApiKey(apiKey);
  if (!user) {
    return reply.status(401).send({ success: false, error: "Invalid API Key" });
  }
  (request as any).user = user;
}

// Credit检查：免费工具用免费额度，付费工具用Credit
export function creditCheck(creditsNeeded: number) {
  return async function (request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    if (!user) return reply.status(401).send({ success: false, error: "Not authenticated" });

    if (creditsNeeded === 0) {
      // 免费工具：检查月度免费额度
      const quota = appDb.checkFreeQuota(user.id);
      if (quota.remaining <= 0) {
        return reply.status(429).send({
          success: false,
          error: "Free monthly quota exhausted",
          error_cn: "本月免费额度已用完",
          free_used: quota.used,
          free_limit: 200,
          upgrade_url: "https://cnbizapi.com/pricing",
        });
      }
    } else {
      // 付费工具：检查Credit余额
      const credits = appDb.getCredits(user.id);
      if (credits < creditsNeeded) {
        return reply.status(402).send({
          success: false,
          error: "Insufficient credits",
          error_cn: "Credit余额不足",
          credits_needed: creditsNeeded,
          credits_remaining: credits,
          purchase_url: "https://cnbizapi.com/pricing",
        });
      }
    }
    (request as any).creditsNeeded = creditsNeeded;
  };
}

// 扣费并记录日志
export function deductAndLog(toolName: string, creditsNeeded: number) {
  return function (user: any, queryInput: string) {
    if (creditsNeeded === 0) {
      appDb.useFreeQuota(user.id);
      appDb.logUsage(user.id, toolName, queryInput, 0, true);
    } else {
      appDb.useCredits(user.id, creditsNeeded);
      appDb.logUsage(user.id, toolName, queryInput, creditsNeeded, false);
    }
  };
}
