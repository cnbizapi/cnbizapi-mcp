import dotenv from "dotenv";
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || "3000"),
  host: process.env.HOST || "0.0.0.0",
  jwtSecret: process.env.JWT_SECRET || "dev-secret",
  appDbPath: process.env.APP_DB_PATH || "./data/app.db",
  odetaType: process.env.ODETA_TYPE || "mock",
  freeMonthlyQuota: parseInt(process.env.FREE_MONTHLY_QUOTA || "200"),
  cacheTtl: parseInt(process.env.CACHE_TTL || "86400"),
  mcpPort: parseInt(process.env.MCP_PORT || "3001"),
};
