import { describe, expect, it } from 'vitest';
import {
  buildMenuForm,
  enabledMenuItems,
  isMenuGroupShown,
  pendingMenuItems,
  reorderMenuGroups,
  reorderMenuItems,
  restoreDefaultMenuForm,
  toMenuSettingsBody,
  type MenuView,
  type MenuViewItem,
} from './menu-settings';

// 菜单设置按可用性过滤与保存编排（design/租户.md §7）：
// 不可用模块不渲染；可用未启用折叠；保存仍提交完整目录并归一化。

const item = (
  key: string,
  moduleKey: string,
  options: { active?: boolean; sort?: number; defaultSort?: number } = {},
): MenuViewItem => ({
  key,
  title: key,
  moduleKey,
  moduleActive: options.active ?? false,
  href: `/${key}`,
  scope: `${moduleKey}:view`,
  defaultSort: options.defaultSort ?? 10,
  sort: options.sort ?? options.defaultSort ?? 10,
  visible: true,
});

const view: MenuView = {
  groups: [
    {
      key: 'design',
      label: '设计',
      defaultSort: 10,
      sort: 10,
      visible: true,
      items: [item('design.packaging', 'packaging')],
    },
    {
      key: 'sales',
      label: '销售',
      defaultSort: 20,
      sort: 20,
      visible: true,
      items: [
        item('sales.customer', 'customer', { sort: 20, defaultSort: 20 }),
        item('sales.order', 'order', { active: true, sort: 10, defaultSort: 10 }),
      ],
    },
    {
      key: 'production',
      label: '生产',
      defaultSort: 40,
      sort: 40,
      visible: true,
      items: [
        item('production.outputs', 'production', {
          active: true,
          sort: 20,
          defaultSort: 20,
        }),
        item('production.issues', 'production', {
          active: true,
          sort: 10,
          defaultSort: 10,
        }),
      ],
    },
    {
      key: 'finance',
      label: '财务',
      defaultSort: 50,
      sort: 50,
      visible: true,
      items: [item('finance.cash', 'finance', { active: true })],
    },
  ],
};

const available = new Set(['order', 'customer', 'production', 'finance']);

describe('菜单设置表单（按租户可用模块）', () => {
  it('不可用模块的分组排在末尾，可用未启用项置于已启用项之后', () => {
    const form = buildMenuForm(view, available);
    expect(form.map((group) => group.key)).toEqual([
      'sales',
      'production',
      'finance',
      'design',
    ]);
    expect(form[0]!.items.map((node) => node.key)).toEqual([
      'sales.order',
      'sales.customer',
    ]);
    expect(isMenuGroupShown(form[0]!)).toBe(true);
    expect(isMenuGroupShown(form[3]!)).toBe(false);
    expect(form[3]!.items[0]!.moduleAvailable).toBe(false);
  });

  it('已启用模块即使不在可用集合中也保持展示', () => {
    const legacy: MenuView = {
      groups: [
        {
          key: 'sales',
          label: '销售',
          defaultSort: 10,
          sort: 10,
          visible: true,
          items: [item('sales.legacy', 'legacy', { active: true })],
        },
      ],
    };
    const form = buildMenuForm(legacy, new Set());
    expect(isMenuGroupShown(form[0]!)).toBe(true);
    expect(enabledMenuItems(form[0]!).map((node) => node.key)).toEqual(['sales.legacy']);
    expect(pendingMenuItems(form[0]!)).toHaveLength(0);
  });

  it('分组可拖拽重排，隐藏分组始终留在末尾', () => {
    const form = buildMenuForm(view, available);
    const next = reorderMenuGroups(form, 'finance', 'sales');
    expect(next?.map((group) => group.key)).toEqual([
      'finance',
      'sales',
      'production',
      'design',
    ]);
    expect(reorderMenuGroups(form, 'design', 'sales')).toBeNull();
  });

  it('只有已启用菜单项参与组内拖拽，未启用项顺序不变', () => {
    const form = buildMenuForm(view, available);
    const next = reorderMenuItems(form, 'production', 'production.outputs', 'production.issues');
    const production = next?.find((group) => group.key === 'production');
    expect(production?.items.map((node) => node.key)).toEqual([
      'production.outputs',
      'production.issues',
    ]);
    // sales 组只有 1 个已启用项，拖动不会产生变化
    expect(reorderMenuItems(form, 'sales', 'sales.order', 'sales.customer')).toBeNull();
  });

  it('恢复默认按 defaultSort 在分段内重排并全部显示', () => {
    const form = buildMenuForm(view, available).map((group) => ({
      ...group,
      visible: false,
      items: group.items.map((node) => ({ ...node, visible: false })),
    }));
    const restored = restoreDefaultMenuForm(form);
    expect(restored.map((group) => group.key)).toEqual([
      'sales',
      'production',
      'finance',
      'design',
    ]);
    const production = restored.find((group) => group.key === 'production');
    expect(production?.items.map((node) => node.key)).toEqual([
      'production.issues',
      'production.outputs',
    ]);
    expect(restored.every((group) => group.visible)).toBe(true);
    expect(restored.every((group) => group.items.every((node) => node.visible))).toBe(true);
  });

  it('保存提交完整目录并按当前顺序归一化', () => {
    const form = buildMenuForm(view, available);
    const body = toMenuSettingsBody(form);
    expect(body.groups.map((group) => [group.key, group.sort])).toEqual([
      ['sales', 10],
      ['production', 20],
      ['finance', 30],
      ['design', 40],
    ]);
    expect(body.items).toHaveLength(6);
    expect(body.items.map((node) => [node.key, node.sort])).toEqual([
      ['sales.order', 10],
      ['sales.customer', 20],
      ['production.issues', 10],
      ['production.outputs', 20],
      ['finance.cash', 10],
      ['design.packaging', 10],
    ]);
  });
});
