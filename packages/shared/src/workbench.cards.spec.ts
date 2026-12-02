import { describe, expect, it } from 'vitest';
import { WORKBENCH_CARDS, resolveWorkbenchCards } from './workbench.cards';
import type { Scope } from './auth.permissions';

// 经营工作台卡片目录（product/workbench.md R-工作台-001）：
// 可见性 = 租户已启用对应模块 ∩ 账号具备数据源 scope；会话未恢复时不展示。
describe('经营工作台卡片', () => {
  it('卡片 key 唯一', () => {
    const keys = WORKBENCH_CARDS.map((card) => card.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('模块未启用时不返回对应卡片', () => {
    const permissions: Scope[] = [
      'finance:view',
      'production:view',
      'inventory:view',
      'order:view',
      'purchase:view',
    ];
    expect(resolveWorkbenchCards([], permissions)).toEqual([]);
    expect(
      resolveWorkbenchCards(['finance'], permissions).map((card) => card.key),
    ).toEqual(['finance.summary']);
  });

  it('缺少数据源 scope 时不返回对应卡片', () => {
    const modules = ['finance', 'production', 'order', 'purchase'];
    const cards = resolveWorkbenchCards(modules, ['workbench:view', 'finance:view']);
    expect(cards.map((card) => card.key)).toEqual(['finance.summary']);
  });

  it('会话未恢复（permissions 为 null）时不返回卡片', () => {
    expect(resolveWorkbenchCards(['finance'], null)).toEqual([]);
  });

  it('系统管理员权限与全部模块下返回全部卡片', () => {
    const allScopes: Scope[] = [
      'finance:view',
      'production:view',
      'inventory:view',
      'order:view',
      'purchase:view',
    ];
    expect(
      resolveWorkbenchCards(
        ['finance', 'production', 'order', 'purchase'],
        allScopes,
      ),
    ).toHaveLength(WORKBENCH_CARDS.length);
  });
});
