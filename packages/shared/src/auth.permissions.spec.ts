import { describe, expect, it } from 'vitest';
import {
  ASSIGNABLE_SCOPES,
  FORBIDDEN_CUSTOM_SCOPE,
  LEGACY_ROLE_LABELS,
  MIGRATION_ROLE_TEMPLATES,
  PLATFORM_ROLE_LABELS,
  PLATFORM_ROLE_SCOPES,
  PLATFORM_ROLES,
  PLATFORM_SCOPES,
  SCOPES,
  SCOPE_DOMAINS,
  SYSTEM_ROLE_CODE,
  SYSTEM_ROLE_ID,
  SYSTEM_ROLE_SCOPES,
  hasPermission,
  hasPlatformScope,
  countUnavailableScopes,
  isAssignableScope,
  isPlatformRole,
  isReservedRoleCode,
  normalizeScopes,
  platformScopeSatisfied,
  scopeSatisfied,
} from './auth.permissions';
import type { PlatformScope, Scope } from './auth.permissions';

// 角色与权限目录（product/账号与权限.md R-账号与权限-003 / R-006）：
// 系统角色仅 ADMIN 且拥有全部 scope；自定义角色权限来自 SCOPES 且不能含 account:manage。
describe('系统角色与权限目录', () => {
  it('系统角色只有 ADMIN，拥有全部 scope', () => {
    expect(SYSTEM_ROLE_CODE).toBe('ADMIN');
    expect(SYSTEM_ROLE_ID).toMatch(/^[0-9a-f-]{36}$/);
    expect(SYSTEM_ROLE_SCOPES).toEqual(SCOPES);
    expect(isReservedRoleCode('ADMIN')).toBe(true);
    expect(isReservedRoleCode('SALES')).toBe(false);
  });

  it('自定义角色不能包含 account:manage，且至少保留一个可分配 scope', () => {
    expect(ASSIGNABLE_SCOPES).not.toContain('account:manage');
    expect(ASSIGNABLE_SCOPES.length).toBeGreaterThan(0);
    expect(isAssignableScope('account:manage')).toBe(false);
    expect(isAssignableScope('order:view')).toBe(true);
    expect(isAssignableScope('order:read')).toBe(false);
  });

  it('迁移模板权限合法且不含 account:manage', () => {
    expect(MIGRATION_ROLE_TEMPLATES.map((role) => role.code)).toEqual([
      'SALES',
      'FINANCE',
      'WORKER',
    ]);
    for (const role of MIGRATION_ROLE_TEMPLATES) {
      expect(role.scopes.length).toBeGreaterThan(0);
      for (const scope of role.scopes) {
        expect(SCOPES).toContain(scope);
        expect(scope).not.toBe(FORBIDDEN_CUSTOM_SCOPE);
      }
    }
    expect(MIGRATION_ROLE_TEMPLATES.find((role) => role.code === 'WORKER')?.scopes).toEqual([
      'order:view',
    ]);
    expect(LEGACY_ROLE_LABELS.WORKER).toBe('工人');
  });

  it('权限归一化去重并按目录顺序排序', () => {
    expect(normalizeScopes(['order:manage', 'order:view', 'order:manage', 'bad'])).toEqual([
      'order:view',
      'order:manage',
    ]);
  });

  // 技术方案 §8.2：manage 默认包含同域 view；权限目录只列 manage 时也能查看
  it('manage 包含同域 view，反之不成立', () => {
    expect(scopeSatisfied(['order:manage'], 'order:view')).toBe(true);
    expect(scopeSatisfied(['finance:manage'], 'finance:view')).toBe(true);
    expect(scopeSatisfied(['order:view'], 'order:manage')).toBe(false);
    // 无 view/manage 配对的 scope 不受包含规则影响
    expect(scopeSatisfied(['account:manage'], 'account:view' as Scope)).toBe(false);
    expect(scopeSatisfied(['audit:view'], 'audit:manage' as Scope)).toBe(false);
  });

  it('权限判定忽略未知值，空权限一律拒绝', () => {
    expect(hasPermission(['order:manage'], 'order:view')).toBe(true);
    expect(hasPermission(['order:view', 'unknown'], 'order:manage')).toBe(false);
    expect(hasPermission(null, 'order:view')).toBe(false);
    expect(hasPermission([], 'audit:view')).toBe(false);
    expect(hasPermission(['profit:view'], 'profit:view')).toBe(true);
  });

  it('统计角色上当前不可用的权限数量', () => {
    const availableDomains = new Set(['order', 'account', 'audit']);
    const domains = SCOPE_DOMAINS.map((domain) => ({
      ...domain,
      available: availableDomains.has(domain.domain),
    }));

    expect(
      countUnavailableScopes(
        ['order:view', 'finance:view', 'finance:manage', 'account:manage'],
        domains,
      ),
    ).toBe(2);
    expect(countUnavailableScopes([], domains)).toBe(0);
  });
});

// 平台运营身份与租户身份是两套命名空间（design/账号与权限.md R-账号与权限-004）：
describe('平台运营权限', () => {
  it('每个平台角色都有标签与 scope', () => {
    for (const role of PLATFORM_ROLES) {
      expect(PLATFORM_ROLE_LABELS[role]).toBeTruthy();
      expect(PLATFORM_ROLE_SCOPES[role].length).toBeGreaterThan(0);
    }
  });

  it('平台管理员拥有全部平台 scope', () => {
    expect(PLATFORM_ROLE_SCOPES.PLATFORM_ADMIN).toEqual(PLATFORM_SCOPES);
    expect(hasPlatformScope('PLATFORM_ADMIN', 'platform:tenant:manage')).toBe(true);
    expect(hasPlatformScope('PLATFORM_ADMIN', 'platform:account:manage')).toBe(true);
    expect(hasPlatformScope('PLATFORM_ADMIN', 'platform:audit:view')).toBe(true);
  });

  it('平台 manage 包含 tenant view，反之不成立', () => {
    expect(platformScopeSatisfied(['platform:tenant:manage'], 'platform:tenant:view')).toBe(true);
    expect(platformScopeSatisfied(['platform:tenant:view'], 'platform:tenant:manage')).toBe(false);
    expect(platformScopeSatisfied(['platform:account:manage'], 'platform:tenant:view')).toBe(false);
    expect(
      platformScopeSatisfied(['platform:audit:view'], 'platform:audit:manage' as PlatformScope),
    ).toBe(false);
  });

  it('租户角色不能获得平台 scope，平台角色不能获得租户 scope', () => {
    expect(isPlatformRole('ADMIN')).toBe(false);
    expect(hasPlatformScope('ADMIN', 'platform:tenant:view')).toBe(false);
    expect(hasPermission(['account:manage'], 'order:view')).toBe(false);
  });

  it('未知平台角色无任何 scope', () => {
    expect(isPlatformRole('GUEST')).toBe(false);
    expect(hasPlatformScope(null, 'platform:tenant:view')).toBe(false);
    expect(hasPlatformScope('GUEST', 'platform:tenant:view')).toBe(false);
  });
});
