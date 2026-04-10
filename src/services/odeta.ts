/**
 * odeta 数据访问层 - ChinaBiz MCP
 * 通过 HTTP 调用 ClickZetta Python 服务
 */
import NodeCache from 'node-cache';
import { config } from '../config';

const cache = new NodeCache({ stdTTL: config.cacheTtl });
const CLICKZETTA_SERVICE = 'http://127.0.0.1:3003';

async function httpGet(endpoint: string, params: Record<string, string | number>): Promise<any> {
  const url = new URL(CLICKZETTA_SERVICE + endpoint);
  Object.entries(params).forEach(([key, value]) => {
    url.searchParams.append(key, String(value));
  });
  
  const response = await fetch(url.toString());
  const data = await response.json() as any;
  
  if (!data.success && response.status >= 400) {
    throw new Error(data.error || 'ClickZetta service error');
  }
  
  return data;
}

// ===== 缓存辅助 =====
function cacheGet<T>(key: string): T | undefined { return cache.get(key); }
function cacheSet(key: string, val: any) { cache.set(key, val); }

// ================================================================
//                       数据访问接口
// ================================================================
export const odeta = {
  // 1. 企业模糊搜索
  async searchCompany(keyword: string, limit: number = 20) {
    const ck = `search:${keyword}:${limit}`;
    const cached = cacheGet<any>(ck);
    if (cached) return cached.data;

    const result = await httpGet('/search', { keyword, limit });
    cacheSet(ck, result);
    return result.data || [];
  },

  // 2. 企业基本工商信息
  async getCompanyBasic(identifier: string) {
    const ck = `basic:${identifier}`;
    const cached = cacheGet<any>(ck);
    if (cached) return cached;

    const result = await httpGet('/basic', { identifier });
    const data = result.data || null;
    cacheSet(ck, data);
    return data;
  },

  // 3. 企业二要素验证
  async verifyCompany(name: string, uscc: string) {
    const basic = await this.getCompanyBasic(name);
    if (!basic) return false;
    return basic.credit_no === uscc;
  },

  // 4. 股东信息
  async getShareholders(identifier: string) {
    const basic = await this.getCompanyBasic(identifier);
    if (!basic?.company_id) return [];
    const cid = basic.company_id;
    const ck = `shareholders:${cid}`;
    const cached = cacheGet<any>(ck);
    if (cached) return cached;
    
    const result = await httpGet('/shareholders', { company_id: cid });
    const data = result.data || [];
    cacheSet(ck, data);
    return data;
  },

  // 5. 高管信息
  async getExecutives(identifier: string) {
    const basic = await this.getCompanyBasic(identifier);
    if (!basic?.company_id) return [];
    const cid = basic.company_id;
    const ck = `executives:${cid}`;
    const cached = cacheGet<any>(ck);
    if (cached) return cached;
    
    const result = await httpGet('/executives', { company_id: cid });
    const data = result.data || [];
    cacheSet(ck, data);
    return data;
  },

  // 6. 对外投资
  async getInvestments(identifier: string) {
    const basic = await this.getCompanyBasic(identifier);
    if (!basic?.company_id) return [];
    const cid = basic.company_id;
    const ck = `investments:${cid}`;
    const cached = cacheGet<any>(ck);
    if (cached) return cached;
    
    const result = await httpGet('/investments', { company_id: cid });
    const data = result.data || [];
    cacheSet(ck, data);
    return data;
  },

  // 7. 法律风险
  async getLegalRisks(identifier: string) {
    const basic = await this.getCompanyBasic(identifier);
    if (!basic?.company_id) return { court_announcements: [], dishonest_persons: [], court_executions: [] };
    const cid = basic.company_id;
    const ck = `legal:${cid}`;
    const cached = cacheGet<any>(ck);
    if (cached) return cached;
    
    const result = await httpGet('/legal-risks', { company_id: cid });
    const data = result.data || { court_announcements: [], dishonest_persons: [], court_executions: [] };
    cacheSet(ck, data);
    return data;
  },

  // 8. 知识产权出质
  async getIpPledge(identifier: string) {
    const basic = await this.getCompanyBasic(identifier);
    if (!basic?.company_id) return [];
    const cid = basic.company_id;
    const ck = `ip_pledge:${cid}`;
    const cached = cacheGet<any>(ck);
    if (cached) return cached;
    
    const result = await httpGet('/ip-pledge', { company_id: cid });
    const data = result.data || [];
    cacheSet(ck, data);
    return data;
  },

  // 9. 年报数据
  async getAnnualReport(identifier: string) {
    const basic = await this.getCompanyBasic(identifier);
    if (!basic?.company_id) return [];
    const cid = basic.company_id;
    const ck = `annual:${cid}`;
    const cached = cacheGet<any>(ck);
    if (cached) return cached;
    
    const result = await httpGet('/annual-report', { company_id: cid });
    const data = result.data || [];
    cacheSet(ck, data);
    return data;
  },

  // 10. 分支机构
  async getBranches(identifier: string) {
    const basic = await this.getCompanyBasic(identifier);
    if (!basic?.company_id) return [];
    const cid = basic.company_id;
    const ck = `branches:${cid}`;
    const cached = cacheGet<any>(ck);
    if (cached) return cached;
    
    const result = await httpGet('/branches', { company_id: cid });
    const data = result.data || [];
    cacheSet(ck, data);
    return data;
  },

  // 11. 变更记录
  async getChanges(identifier: string) {
    const basic = await this.getCompanyBasic(identifier);
    if (!basic?.company_id) return [];
    const cid = basic.company_id;
    const ck = `changes:${cid}`;
    const cached = cacheGet<any>(ck);
    if (cached) return cached;
    
    const result = await httpGet('/changes', { company_id: cid });
    const data = result.data || [];
    cacheSet(ck, data);
    return data;
  },

  // 12. 全量画像
  async getCompanyFull(identifier: string) {
    const basic = await this.getCompanyBasic(identifier);
    if (!basic) return null;
    
    const [shareholders, executives, investments, legalRisks, ipPledge, annualReport, branches, changes] = await Promise.all([
      this.getShareholders(identifier), this.getExecutives(identifier),
      this.getInvestments(identifier), this.getLegalRisks(identifier),
      this.getIpPledge(identifier), this.getAnnualReport(identifier),
      this.getBranches(identifier), this.getChanges(identifier),
    ]);
    
    return { basic, shareholders, executives, investments, legal_risks: legalRisks, ip_pledge: ipPledge, annual_report: annualReport, branches, changes };
  },
};
