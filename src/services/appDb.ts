import Database from "better-sqlite3";
import { config } from "../config";
import { v4 as uuidv4 } from "uuid";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";

// 确保data目录存在
const dir = path.dirname(config.appDbPath);
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

const db = new Database(config.appDbPath);
db.pragma("journal_mode = WAL");

// 初始化表结构
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    github_id TEXT UNIQUE,
    api_key TEXT UNIQUE NOT NULL,
    credits INTEGER DEFAULT 0,
    free_used INTEGER DEFAULT 0,
    free_reset_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS usage_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    tool_name TEXT NOT NULL,
    query_input TEXT,
    credits_used INTEGER DEFAULT 0,
    is_free INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_users_api_key ON users(api_key);
  CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
  CREATE INDEX IF NOT EXISTS idx_usage_user ON usage_logs(user_id, created_at);
`);

// 生成API Key
function generateApiKey(): string {
  return "cbz_" + uuidv4().replace(/-/g, "");
}

// 获取当月首日
function monthStart(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

export const appDb = {
  // 注册用户（邮箱）
  registerByEmail(email: string, password: string) {
    const id = uuidv4();
    const passwordHash = bcrypt.hashSync(password, 10);
    const apiKey = generateApiKey();
    const stmt = db.prepare(
      "INSERT INTO users (id, email, password_hash, api_key, free_reset_at) VALUES (?, ?, ?, ?, ?)"
    );
    stmt.run(id, email.toLowerCase(), passwordHash, apiKey, monthStart());
    return { id, email, api_key: apiKey };
  },

  // 邮箱登录
  loginByEmail(email: string, password: string) {
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email.toLowerCase()) as any;
    if (!user) return null;
    if (!bcrypt.compareSync(password, user.password_hash)) return null;
    return user;
  },

  // 通过API Key获取用户
  getUserByApiKey(apiKey: string) {
    return db.prepare("SELECT * FROM users WHERE api_key = ?").get(apiKey) as any;
  },

  // 通过ID获取用户
  getUserById(id: string) {
    return db.prepare("SELECT * FROM users WHERE id = ?").get(id) as any;
  },

  // 检查免费额度（自动按月重置）
  checkFreeQuota(userId: string): { remaining: number; used: number } {
    const user = db.prepare("SELECT free_used, free_reset_at FROM users WHERE id = ?").get(userId) as any;
    const currentMonth = monthStart();
    if (user.free_reset_at !== currentMonth) {
      db.prepare("UPDATE users SET free_used = 0, free_reset_at = ? WHERE id = ?").run(currentMonth, userId);
      return { remaining: config.freeMonthlyQuota, used: 0 };
    }
    return { remaining: Math.max(0, config.freeMonthlyQuota - user.free_used), used: user.free_used };
  },

  // 消耗免费额度
  useFreeQuota(userId: string, count: number = 1) {
    db.prepare("UPDATE users SET free_used = free_used + ? WHERE id = ?").run(count, userId);
  },

  // 检查Credit余额
  getCredits(userId: string): number {
    const user = db.prepare("SELECT credits FROM users WHERE id = ?").get(userId) as any;
    return user?.credits || 0;
  },

  // 消耗Credit
  useCredits(userId: string, amount: number) {
    db.prepare("UPDATE users SET credits = credits - ? WHERE id = ?").run(amount, userId);
  },

  // 充值Credit
  addCredits(userId: string, amount: number) {
    db.prepare("UPDATE users SET credits = credits + ? WHERE id = ?").run(amount, userId);
  },

  // 记录查询日志
  logUsage(userId: string, toolName: string, queryInput: string, creditsUsed: number, isFree: boolean) {
    db.prepare(
      "INSERT INTO usage_logs (user_id, tool_name, query_input, credits_used, is_free) VALUES (?, ?, ?, ?, ?)"
    ).run(userId, toolName, queryInput, creditsUsed, isFree ? 1 : 0);
  },

  // 获取用量统计
  getUsageStats(userId: string) {
    const total = db.prepare("SELECT COUNT(*) as count FROM usage_logs WHERE user_id = ?").get(userId) as any;
    const thisMonth = db.prepare(
      "SELECT COUNT(*) as count, SUM(credits_used) as credits FROM usage_logs WHERE user_id = ? AND created_at >= ?"
    ).get(userId, monthStart()) as any;
    return {
      total_queries: total.count,
      this_month_queries: thisMonth.count,
      this_month_credits_used: thisMonth.credits || 0,
    };
  },
};
