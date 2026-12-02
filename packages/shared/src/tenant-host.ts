// 租户子域 Host 解析的唯一实现（design/租户.md §6.7、ADR-019）：
// server 的公开品牌 / 登录边界与 web 的 Proxy（子域根分流）共用同一份规则。
// 只做字符串解析，不查库；基域为空或非法时一律返回 null（子域能力关闭）。
import { RESERVED_SUBDOMAINS } from './tenant.schemas';

// 基域只接受合法域名（可含子域层级），不能是 IP；本地用 lvh.me，测试用独立域名。
const DOMAIN_PATTERN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const IPV4_PATTERN = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/** 归一化 Host：去空白、转小写、去端口；IPv6（[::1]）与空值返回 null。 */
export function normalizeHost(host: string | undefined | null): string | null {
  const raw = (host ?? '').trim().toLowerCase();
  if (!raw) {
    return null;
  }
  if (raw.startsWith('[')) {
    return null;
  }
  const withoutPort = raw.split(':')[0] ?? '';
  return withoutPort || null;
}

/** 归一化并校验基域：去首尾点、转小写；空、IPv4、非法域名返回 null。 */
export function normalizeBaseDomain(baseDomain: string | undefined | null): string | null {
  const raw = (baseDomain ?? '').trim().toLowerCase();
  if (!raw) {
    return null;
  }
  const candidate = raw.replace(/^\.+/, '').replace(/\.+$/, '');
  if (!candidate || IPV4_PATTERN.test(candidate) || !DOMAIN_PATTERN.test(candidate)) {
    return null;
  }
  return candidate;
}

/**
 * 从 Host 提取租户子域前缀。
 * 基域为空 / 非法、Host 不是 `.<基域>`、前缀为空 / 多级 / 保留词 → null。
 */
export function extractTenantSubdomain(
  host: string | undefined | null,
  baseDomain: string | undefined | null,
): string | null {
  const base = normalizeBaseDomain(baseDomain);
  if (!base) {
    return null;
  }
  const normalized = normalizeHost(host);
  if (!normalized || !normalized.endsWith(`.${base}`)) {
    return null;
  }
  const prefix = normalized.slice(0, -(base.length + 1));
  if (!prefix || prefix.includes('.')) {
    return null;
  }
  // 主站 / 运营 / 接口等保留前缀属于平台自身，不能当作租户子域
  if ((RESERVED_SUBDOMAINS as readonly string[]).includes(prefix)) {
    return null;
  }
  return prefix;
}
