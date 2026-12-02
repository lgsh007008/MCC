import { describe, expect, it } from 'vitest';
import { SCOPE_DOMAINS } from './auth.permissions';
import {
  isModuleKey,
  isScopeDomainAvailable,
  MODULE_KEYS,
  SCOPE_DOMAIN_MODULE,
} from './module-keys';

// 模块标识清单与映射的完整性（design/租户.md §6.5 / design/账号与权限.md §7）：
// 清单是唯一维护处；新增领域漏映射时这组用例直接失败。

describe('模块标识清单', () => {
  it('无重复标识', () => {
    expect(new Set(MODULE_KEYS).size).toBe(MODULE_KEYS.length);
  });

  it('识别函数只接受清单内标识', () => {
    expect(isModuleKey('order')).toBe(true);
    expect(isModuleKey('not_a_module')).toBe(false);
  });
});

describe('权限域 → 模块映射', () => {
  it('权限目录中的每个领域都有映射条目（内核域显式映射为 null）', () => {
    for (const domain of SCOPE_DOMAINS) {
      expect(SCOPE_DOMAIN_MODULE).toHaveProperty(domain.domain);
    }
  });

  it('业务域映射到的模块必须在清单内', () => {
    for (const moduleKey of Object.values(SCOPE_DOMAIN_MODULE)) {
      if (moduleKey !== null) {
        expect(MODULE_KEYS).toContain(moduleKey);
      }
    }
  });

  it('内核域（账号、审计）不属于任何业务模块', () => {
    expect(SCOPE_DOMAIN_MODULE.account).toBeNull();
    expect(SCOPE_DOMAIN_MODULE.audit).toBeNull();
  });
});

describe('权限域可用判断', () => {
  it('业务域需要对应模块处于启用扩展中', () => {
    expect(isScopeDomainAvailable('order', ['order'])).toBe(true);
    expect(isScopeDomainAvailable('order', ['customer'])).toBe(false);
    expect(isScopeDomainAvailable('inventory', ['production'])).toBe(true);
    expect(isScopeDomainAvailable('profit', ['order'])).toBe(true);
  });

  it('内核域与未知域始终可用', () => {
    expect(isScopeDomainAvailable('account', [])).toBe(true);
    expect(isScopeDomainAvailable('audit', [])).toBe(true);
    expect(isScopeDomainAvailable('unknown', [])).toBe(true);
  });
});
