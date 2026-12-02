import { describe, expect, it } from 'vitest';
import { extractTenantSubdomain, normalizeBaseDomain, normalizeHost } from './tenant-host';

describe('normalizeHost', () => {
  it('去空白、转小写并去端口', () => {
    expect(normalizeHost('  Meihao.Hepaios.com:3000 ')).toBe('meihao.hepaios.com');
  });

  it('空值与 IPv6 返回 null', () => {
    expect(normalizeHost(undefined)).toBeNull();
    expect(normalizeHost('')).toBeNull();
    expect(normalizeHost('[::1]:3000')).toBeNull();
  });
});

describe('normalizeBaseDomain', () => {
  it('接受合法域名并去除首尾点', () => {
    expect(normalizeBaseDomain('.Hepaios.com.')).toBe('hepaios.com');
    expect(normalizeBaseDomain('lvh.me')).toBe('lvh.me');
  });

  it('拒绝 IP 与非法域名', () => {
    expect(normalizeBaseDomain('127.0.0.1')).toBeNull();
    expect(normalizeBaseDomain('localhost')).toBeNull();
    expect(normalizeBaseDomain('hepaios')).toBeNull();
    expect(normalizeBaseDomain('')).toBeNull();
  });
});

describe('extractTenantSubdomain', () => {
  it('取出单级子域前缀', () => {
    expect(extractTenantSubdomain('meihao.hepaios.com', 'hepaios.com')).toBe('meihao');
    expect(extractTenantSubdomain('MEIHAO.hepaios.com:443', 'hepaios.com')).toBe('meihao');
  });

  it('主站、多级前缀与保留词不算租户子域', () => {
    expect(extractTenantSubdomain('hepaios.com', 'hepaios.com')).toBeNull();
    expect(extractTenantSubdomain('a.b.hepaios.com', 'hepaios.com')).toBeNull();
    expect(extractTenantSubdomain('api.hepaios.com', 'hepaios.com')).toBeNull();
    expect(extractTenantSubdomain('www.hepaios.com', 'hepaios.com')).toBeNull();
  });

  it('基域为空或非法时关闭子域能力', () => {
    expect(extractTenantSubdomain('meihao.hepaios.com', '')).toBeNull();
    expect(extractTenantSubdomain('meihao.127.0.0.1', '127.0.0.1')).toBeNull();
  });

  it('Host 与基域不匹配时返回 null', () => {
    expect(extractTenantSubdomain('meihao.example.com', 'hepaios.com')).toBeNull();
    expect(extractTenantSubdomain(undefined, 'hepaios.com')).toBeNull();
  });
});
