import { FastifyInstance } from "fastify";
import { appDb } from "../services/appDb";
import { config } from "../config";

export async function authRoutes(app: FastifyInstance) {
  // 注册
  app.post("/v1/auth/register", async (request, reply) => {
    const { email, password } = request.body as { email?: string; password?: string };
    if (!email || !password) {
      return reply.status(400).send({ success: false, error: "email and password are required" });
    }
    if (password.length < 6) {
      return reply.status(400).send({ success: false, error: "password must be at least 6 characters" });
    }
    try {
      const user = appDb.registerByEmail(email, password);
      // 给新注册测试账号赠送 100 Credits
      appDb.addCredits(user.id, 10000);
      return {
        success: true,
        message: "Registration successful! Here is your API Key. / 注册成功！以下是你的API Key。",
        data: {
          api_key: user.api_key,
          free_monthly_quota: config.freeMonthlyQuota,
          test_credits: 10000,
          email: user.email,
        },
        quickstart: {
          curl_example: `curl -H "Authorization: Bearer ${user.api_key}" "https://cnbizapi.com/v1/company/search?keyword=腾讯"`,
          mcp_config: {
            mcpServers: {
              cnbizapi: {
                url: "https://mcp.cnbizapi.com/sse",
                headers: { Authorization: `Bearer ${user.api_key}` },
              },
            },
          },
        },
      };
    } catch (e: any) {
      if (e.message?.includes("UNIQUE constraint failed")) {
        return reply.status(409).send({ success: false, error: "Email already registered / 邮箱已注册" });
      }
      throw e;
    }
  });

  // 登录
  app.post("/v1/auth/login", async (request, reply) => {
    const { email, password } = request.body as { email?: string; password?: string };
    if (!email || !password) {
      return reply.status(400).send({ success: false, error: "email and password are required" });
    }
    const user = appDb.loginByEmail(email, password);
    if (!user) {
      return reply.status(401).send({ success: false, error: "Invalid email or password / 邮箱或密码错误" });
    }
    const quota = appDb.checkFreeQuota(user.id);
    return {
      success: true,
      data: {
        api_key: user.api_key,
        email: user.email,
        credits: user.credits,
        free_remaining: quota.remaining,
      },
    };
  });

  // 查询账户信息（需要API Key）
  app.get("/v1/auth/me", async (request, reply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      return reply.status(401).send({ success: false, error: "Authorization required" });
    }
    const user = appDb.getUserByApiKey(authHeader.slice(7));
    if (!user) return reply.status(401).send({ success: false, error: "Invalid API Key" });

    const quota = appDb.checkFreeQuota(user.id);
    const stats = appDb.getUsageStats(user.id);

    return {
      success: true,
      data: {
        email: user.email,
        api_key: user.api_key,
        credits: user.credits,
        free_monthly_quota: config.freeMonthlyQuota,
          test_credits: 10000,
        free_used_this_month: quota.used,
        free_remaining: quota.remaining,
        usage: stats,
        created_at: user.created_at,
      },
    };
  });
}
