import { describe, expect, it } from 'vitest';
import {
  MIGRATION_ROLE_TEMPLATES,
  MODULE_KEYS,
  NAV_GROUPS,
  NAV_ITEMS,
  SYSTEM_ROLE_SCOPES,
  type MenuSettings,
  type TenantExtensionSummary,
} from '@mcc/shared';
import {
  GENERIC_HOME_PATH,
  findNavByPath,
  mobileEntryVisibility,
  platformNavItems,
  resolveHomePath,
  resolveHomeTitle,
  scopeForMobilePath,
  scopeForPath,
  visibleNavGroups,
} from './nav';

// 菜单目录（design/平台布局.md §1.3）：结构与默认顺序在共享层，web 只做图标映射与渲染。
const extensionOf = (moduleKey: string, name: string): TenantExtensionSummary => ({
  id: `ext-${moduleKey}`,
  extensionCode: `tn00001_${moduleKey}`,
  moduleKey,
  name,
  status: 'active',
  note: '',
});

const orderExtension = extensionOf('order', '销售单');
const customerExtension = extensionOf('customer', '客户档案');
const purchaseExtension = extensionOf('purchase', '采购单');
const supplierExtension = extensionOf('supplier', '供应商');
const productionExtension = extensionOf('production', '生产与库存');
const financeExtension = extensionOf('finance', '财务');
const packagingExtension = extensionOf('packaging', '包装设计');
const workbenchExtension = extensionOf('sawmill_workbench', '经营工作台');
const groupStandardExtension = extensionOf('group_standard', '团标管理');
const allExtensions = [
  orderExtension,
  customerExtension,
  purchaseExtension,
  supplierExtension,
  productionExtension,
  financeExtension,
  packagingExtension,
  workbenchExtension,
];

const settingsOf = (input: Partial<MenuSettings>): MenuSettings => ({
  groups: input.groups ?? [],
  items: input.items ?? [],
});

// 菜单目录约定：分组、菜单项 key 全局唯一；每个菜单项的分组存在；模块标识在共享清单内。
describe('菜单目录', () => {
  it('分组与菜单项 key 唯一，菜单项分组与模块均有效', () => {
    const groupKeys = NAV_GROUPS.map((group) => group.key);
    const itemKeys = NAV_ITEMS.map((item) => item.key);
    expect(new Set(groupKeys).size).toBe(groupKeys.length);
    expect(new Set(itemKeys).size).toBe(itemKeys.length);
    for (const item of NAV_ITEMS) {
      expect(groupKeys).toContain(item.groupKey);
      expect(MODULE_KEYS).toContain(item.moduleKey);
    }
  });

  it('分组与菜单项的图标互不重复', () => {
    const groups = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, [
      ...allExtensions,
      groupStandardExtension,
    ]);
    const icons = [
      ...groups.flatMap((group) => [group.icon, ...group.items.map((item) => item.icon)]),
      ...platformNavItems.map((item) => item.icon),
    ];
    expect(new Set(icons).size).toBe(icons.length);
  });
});

// 租户首页目标（R-平台布局-005 / R-租户-005）：由首页模式决定，
// 只受模块启用与账号权限影响，不受菜单显隐影响。
describe('租户首页目标', () => {
  it('通用首页模式或未配置模块时回 /admin', () => {
    expect(resolveHomePath('generic', null, SYSTEM_ROLE_SCOPES, allExtensions)).toBe(
      GENERIC_HOME_PATH,
    );
    expect(resolveHomePath('generic', 'packaging', SYSTEM_ROLE_SCOPES, allExtensions)).toBe(
      GENERIC_HOME_PATH,
    );
    expect(resolveHomePath('module', null, SYSTEM_ROLE_SCOPES, allExtensions)).toBe(
      GENERIC_HOME_PATH,
    );
  });

  it('模块首页模式取该模块的规范首页项', () => {
    expect(resolveHomePath('module', 'packaging', SYSTEM_ROLE_SCOPES, allExtensions)).toBe(
      '/admin/packaging-design',
    );
    expect(resolveHomePath('module', 'sawmill_workbench', SYSTEM_ROLE_SCOPES, allExtensions)).toBe(
      '/admin/workbench',
    );
    expect(resolveHomePath('module', 'production', SYSTEM_ROLE_SCOPES, [productionExtension])).toBe(
      '/admin/production/batches',
    );
  });

  it('模块未启用或已停用时回 /admin', () => {
    expect(resolveHomePath('module', 'packaging', SYSTEM_ROLE_SCOPES, [])).toBe(
      GENERIC_HOME_PATH,
    );
    expect(
      resolveHomePath('module', 'packaging', SYSTEM_ROLE_SCOPES, [
        { ...packagingExtension, status: 'disabled' },
      ]),
    ).toBe(GENERIC_HOME_PATH);
  });

  it('账号缺该模块权限时回 /admin', () => {
    expect(resolveHomePath('module', 'order', ['customer:view'], [orderExtension])).toBe(
      GENERIC_HOME_PATH,
    );
    expect(resolveHomePath('module', 'order', SYSTEM_ROLE_SCOPES, [orderExtension])).toBe(
      '/admin/sale-orders',
    );
  });

  it('首页目标不受菜单显隐影响', () => {
    const groups = visibleNavGroups(
      SYSTEM_ROLE_SCOPES,
      null,
      [productionExtension],
      settingsOf({ items: [{ key: 'production.batches', sort: 10, visible: false }] }),
    );
    expect(
      resolveHomePath('module', 'production', SYSTEM_ROLE_SCOPES, [productionExtension]),
    ).toBe('/admin/production/batches');
    expect(groups.find((group) => group.label === '生产')?.items.map((item) => item.title)).toEqual([
      '原木领用',
      '方木产出',
      '库存',
      '库存盘点',
    ]);
  });
});

// 首页标签标题（R-租户-005）：自定义名 > 模块显示名 >「首页」。
describe('首页标签标题', () => {
  it('自定义名非空时优先，忽略首尾空白', () => {
    expect(
      resolveHomeTitle('  工作台  ', 'module', 'sawmill_workbench', SYSTEM_ROLE_SCOPES, [
        workbenchExtension,
      ]),
    ).toBe('工作台');
    expect(
      resolveHomeTitle('首页', 'generic', null, SYSTEM_ROLE_SCOPES, allExtensions),
    ).toBe('首页');
  });

  it('自定义名为空时取模块显示名，单菜单项模块取扩展名称', () => {
    expect(
      resolveHomeTitle('', 'module', 'sawmill_workbench', SYSTEM_ROLE_SCOPES, [
        workbenchExtension,
      ]),
    ).toBe('经营工作台');
    expect(
      resolveHomeTitle('   ', 'module', 'order', SYSTEM_ROLE_SCOPES, [
        extensionOf('order', '订单管理'),
      ]),
    ).toBe('订单管理');
    expect(
      resolveHomeTitle('', 'module', 'production', SYSTEM_ROLE_SCOPES, [
        productionExtension,
      ]),
    ).toBe('生产批次');
  });

  it('通用首页或未配置模块时回「首页」', () => {
    expect(resolveHomeTitle('', 'generic', null, SYSTEM_ROLE_SCOPES, allExtensions)).toBe('首页');
    expect(resolveHomeTitle('', 'module', null, SYSTEM_ROLE_SCOPES, allExtensions)).toBe('首页');
  });

  it('模块未启用或账号无权限时回「首页」', () => {
    expect(resolveHomeTitle('', 'module', 'packaging', SYSTEM_ROLE_SCOPES, [])).toBe('首页');
    expect(
      resolveHomeTitle('', 'module', 'order', ['customer:view'], [orderExtension]),
    ).toBe('首页');
  });
});

// 与首页同路径的入口不再强制合并（R-平台布局-005）：显示/隐藏完全由菜单设置决定。
describe('首页同路径菜单项', () => {
  it('模块启用时正常显示，菜单设置隐藏后整组不显示', () => {
    const shown = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, [workbenchExtension]);
    expect(shown.map((group) => group.label)).toEqual(['工作台']);
    expect(shown[0]?.items.map((item) => item.title)).toEqual(['经营工作台']);

    const hidden = visibleNavGroups(
      SYSTEM_ROLE_SCOPES,
      null,
      [workbenchExtension],
      settingsOf({ items: [{ key: 'workbench.home', sort: 10, visible: false }] }),
    );
    expect(hidden).toEqual([]);
  });
});

// 菜单可见性（product/账号与权限.md R-账号与权限-003）
describe('菜单可见性', () => {
  it('无扩展时没有任何菜单；全部扩展时 6 个分组、13 个菜单项', () => {
    expect(visibleNavGroups(SYSTEM_ROLE_SCOPES).flatMap((group) => group.items)).toHaveLength(0);
    const all = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, allExtensions);
    expect(all.map((group) => group.label)).toEqual([
      '工作台',
      '设计',
      '销售',
      '采购',
      '生产',
      '财务',
    ]);
    expect(all.flatMap((group) => group.items)).toHaveLength(13);
    expect(all.find((group) => group.label === '销售')?.items.map((item) => item.title)).toEqual([
      '销售单',
      '客户档案',
    ]);
  });

  it('菜单项顺序按租户设置覆盖，分组顺序按分组设置覆盖', () => {
    const all = visibleNavGroups(
      SYSTEM_ROLE_SCOPES,
      null,
      allExtensions,
      settingsOf({
        groups: [{ key: 'purchase', sort: 5, visible: true }],
        items: [{ key: 'customer.list', sort: 5, visible: true }],
      }),
    );
    expect(all.map((group) => group.label)).toEqual([
      '工作台',
      '采购',
      '设计',
      '销售',
      '生产',
      '财务',
    ]);
    expect(all.find((group) => group.label === '销售')?.items.map((item) => item.title)).toEqual([
      '客户档案',
      '销售单',
    ]);
  });

  it('隐藏分组时整组不渲染，隐藏菜单项时单项不渲染', () => {
    const noDesign = visibleNavGroups(
      SYSTEM_ROLE_SCOPES,
      null,
      allExtensions,
      settingsOf({ groups: [{ key: 'design', sort: 10, visible: false }] }),
    );
    expect(noDesign.some((group) => group.label === '设计')).toBe(false);

    const noInventory = visibleNavGroups(
      SYSTEM_ROLE_SCOPES,
      null,
      [productionExtension],
      settingsOf({ items: [{ key: 'production.inventory', sort: 40, visible: false }] }),
    );
    expect(
      noInventory.find((group) => group.label === '生产')?.items.map((item) => item.title),
    ).toEqual(['生产批次', '原木领用', '方木产出', '库存盘点']);
  });

  it('模块未启用时不出现其菜单项', () => {
    const groups = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, [orderExtension]);
    expect(groups.map((group) => group.label)).toEqual(['销售']);
    expect(groups[0]?.items.map((item) => item.title)).toEqual(['销售单']);
  });

  it('角色 scope 过滤菜单项，无可见项的分组不渲染', () => {
    const groups = visibleNavGroups(['customer:view'] as const, null, [
      orderExtension,
      customerExtension,
    ]);
    expect(groups.map((group) => group.label)).toEqual(['销售']);
    expect(groups[0]?.items.map((item) => item.title)).toEqual(['客户档案']);

    const worker = MIGRATION_ROLE_TEMPLATES.find((role) => role.code === 'WORKER')!;
    expect(visibleNavGroups(worker.scopes)).toEqual([]);
  });

  it('多菜单项模块按目录展开：生产 5 项、财务 2 项', () => {
    const production = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, [productionExtension]);
    expect(production.find((group) => group.label === '生产')?.items.map((item) => item.title)).toEqual([
      '生产批次',
      '原木领用',
      '方木产出',
      '库存',
      '库存盘点',
    ]);
    const finance = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, [financeExtension]);
    expect(finance.find((group) => group.label === '财务')?.items.map((item) => item.title)).toEqual([
      '资金流水',
      '收支汇总',
    ]);
  });

  it('包装设计在独立的「设计」分组（随 packaging 扩展出现）', () => {
    const design = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, [packagingExtension]).find(
      (group) => group.label === '设计',
    );
    expect(design?.items.map((item) => item.title)).toEqual(['包装设计']);
    expect(design?.items[0]?.href).toBe('/admin/packaging-design');
  });

  it('经营工作台在独立的「工作台」分组（随 sawmill_workbench 扩展出现）', () => {
    const workbench = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, [workbenchExtension]).find(
      (group) => group.label === '工作台',
    );
    expect(workbench?.items.map((item) => item.title)).toEqual(['经营工作台']);
    expect(workbench?.items[0]?.href).toBe('/admin/workbench');
  });

  it('团标 6 项在「业务管理」分组（随 group_standard 扩展出现）', () => {
    const group = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, [groupStandardExtension]).find(
      (item) => item.label === '业务管理',
    );
    expect(group?.items.map((item) => item.title)).toEqual([
      '数据看板',
      '项目台账',
      '选题规划池',
      '征集意见',
      '参编单位',
      '归口协会',
    ]);
    expect(group?.items.map((item) => item.href)).toEqual([
      '/admin/group-standards',
      '/admin/group-standards/projects',
      '/admin/group-standards/topics',
      '/admin/group-standards/opinions',
      '/admin/group-standards/members',
      '/admin/group-standards/associations',
    ]);
  });
});

describe('平台机制页', () => {
  it('审计日志入口仅 audit:view 可见', () => {
    const audit = platformNavItems.find((item) => item.href === '/admin/audit-logs');
    expect(audit?.scope).toBe('audit:view');
  });

  it('角色管理入口仅 account:manage 可见', () => {
    const roles = platformNavItems.find((item) => item.href === '/admin/roles');
    expect(roles?.scope).toBe('account:manage');
  });
});

// 当前菜单项高亮（design/平台布局.md §1.3）：最长 href 优先，
// /admin/production/inventory 是 /admin/production/inventory/counts 的前缀，只能点亮最具体一项。
describe('菜单匹配', () => {
  it('包装设计是设计分组的菜单项，参与高亮与面包屑', () => {
    const groups = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, [packagingExtension]);
    expect(findNavByPath('/admin/packaging-design', groups)).toEqual({
      groupLabel: '设计',
      itemTitle: '包装设计',
      itemHref: '/admin/packaging-design',
    });
  });

  it('父子同前缀时只匹配最具体的菜单项', () => {
    const groups = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, allExtensions);
    expect(findNavByPath('/admin/production/inventory/counts', groups)?.itemHref).toBe(
      '/admin/production/inventory/counts',
    );
    expect(findNavByPath('/admin/production/inventory/counts/new', groups)?.itemHref).toBe(
      '/admin/production/inventory/counts',
    );
    expect(findNavByPath('/admin/production/inventory', groups)?.itemHref).toBe(
      '/admin/production/inventory',
    );
    expect(findNavByPath('/admin/production/issues/abc', groups)?.itemHref).toBe(
      '/admin/production/issues',
    );
  });
});

describe('路由 scope', () => {
  it('新建 / 编辑页要求 manage，列表与详情要求 view', () => {
    expect(scopeForPath('/admin/sale-orders')).toBe('order:view');
    expect(scopeForPath('/admin/sale-orders/new')).toBe('order:manage');
    expect(scopeForPath('/admin/sale-orders/abc/edit')).toBe('order:manage');
    expect(scopeForPath('/admin/customers')).toBe('customer:view');
    expect(scopeForPath('/admin/customers/new')).toBe('customer:manage');
    expect(scopeForPath('/admin/customers/abc/edit')).toBe('customer:manage');
    expect(scopeForPath('/admin/packaging-design')).toBe('packaging:view');
    expect(scopeForPath('/admin/packaging-design/new')).toBe('packaging:manage');
    expect(scopeForPath('/admin/packaging-design/abc')).toBe('packaging:view');
    expect(scopeForPath('/admin/packaging-design/abc/report')).toBe('packaging:view');
    expect(scopeForPath('/admin/purchases')).toBe('purchase:view');
    expect(scopeForPath('/admin/purchases/new')).toBe('purchase:manage');
    expect(scopeForPath('/admin/purchases/abc/edit')).toBe('purchase:manage');
    expect(scopeForPath('/admin/suppliers')).toBe('supplier:view');
    expect(scopeForPath('/admin/suppliers/new')).toBe('supplier:manage');
    expect(scopeForPath('/admin/suppliers/abc/edit')).toBe('supplier:manage');
    expect(scopeForPath('/admin/users')).toBe('account:manage');
    expect(scopeForPath('/admin/roles')).toBe('account:manage');
    expect(scopeForPath('/admin/audit-logs')).toBe('audit:view');
    expect(scopeForPath('/admin/workbench')).toBe('workbench:view');
    expect(scopeForPath('/admin/production/batches')).toBe('production:view');
    expect(scopeForPath('/admin/production/batches/abc')).toBe('production:view');
    expect(scopeForPath('/admin/production/issues')).toBe('production:view');
    expect(scopeForPath('/admin/production/issues/new')).toBe('production:manage');
    expect(scopeForPath('/admin/production/issues/abc/edit')).toBe('production:manage');
    expect(scopeForPath('/admin/production/outputs')).toBe('production:view');
    expect(scopeForPath('/admin/production/outputs/new')).toBe('production:manage');
    expect(scopeForPath('/admin/production/outputs/abc/edit')).toBe('production:manage');
    expect(scopeForPath('/admin/production/inventory')).toBe('inventory:view');
    expect(scopeForPath('/admin/production/inventory/opening')).toBe('inventory:view');
    expect(scopeForPath('/admin/production/inventory/counts')).toBe('inventory:view');
    expect(scopeForPath('/admin/production/inventory/counts/abc')).toBe('inventory:view');
    expect(scopeForPath('/admin/production/inventory/counts/new')).toBe('inventory:manage');
    expect(scopeForPath('/admin/group-standards')).toBe('group_standard:dashboard:view');
    expect(scopeForPath('/admin/group-standards/projects')).toBe('group_standard:project:view');
    expect(scopeForPath('/admin/group-standards/projects/abc')).toBe('group_standard:project:view');
    expect(scopeForPath('/admin/group-standards/topics')).toBe('group_standard:topic:view');
    expect(scopeForPath('/admin/group-standards/opinions')).toBe('group_standard:opinion:view');
    expect(scopeForPath('/admin/group-standards/opinions/abc')).toBe('group_standard:opinion:view');
    expect(scopeForPath('/admin/group-standards/members')).toBe('group_standard:member:view');
    expect(scopeForPath('/admin/group-standards/associations')).toBe('group_standard:association:view');
    expect(scopeForPath('/admin')).toBeNull();
  });
});

// 移动 Web 路由 scope（技术方案 §8.2：PC 与移动共用同一套 scope，不按端拆分）
describe('移动路由 scope', () => {
  it('新建 / 编辑页要求 manage，列表与详情要求 view', () => {
    expect(scopeForMobilePath('/m/sale-orders')).toBe('order:view');
    expect(scopeForMobilePath('/m/sale-orders/new')).toBe('order:manage');
    expect(scopeForMobilePath('/m/sale-orders/abc/edit')).toBe('order:manage');
    expect(scopeForMobilePath('/m/customers/new')).toBe('customer:manage');
    expect(scopeForMobilePath('/m/customers/abc')).toBe('customer:view');
    expect(scopeForMobilePath('/m/purchase')).toBe('purchase:view');
    expect(scopeForMobilePath('/m/purchase/orders/new')).toBe('purchase:manage');
    expect(scopeForMobilePath('/m/purchase/orders/abc/edit')).toBe('purchase:manage');
    expect(scopeForMobilePath('/m/purchase/suppliers/new')).toBe('supplier:manage');
    expect(scopeForMobilePath('/m/purchase/suppliers/abc')).toBe('supplier:view');
    expect(scopeForMobilePath('/m/finance/cash/new')).toBe('finance:manage');
    expect(scopeForMobilePath('/m/finance/cash/abc/edit')).toBe('finance:manage');
    expect(scopeForMobilePath('/m/finance/summary')).toBe('finance:view');
    expect(scopeForMobilePath('/m/production')).toBeNull();
    expect(scopeForMobilePath('/m/production/batches')).toBe('production:view');
    expect(scopeForMobilePath('/m/production/batches/abc')).toBe('production:view');
    expect(scopeForMobilePath('/m/production/issues')).toBe('production:view');
    expect(scopeForMobilePath('/m/production/issues/new')).toBe('production:manage');
    expect(scopeForMobilePath('/m/production/issues/abc/edit')).toBe('production:manage');
    expect(scopeForMobilePath('/m/production/outputs')).toBe('production:view');
    expect(scopeForMobilePath('/m/production/outputs/new')).toBe('production:manage');
    expect(scopeForMobilePath('/m/production/outputs/abc/edit')).toBe('production:manage');
    expect(scopeForMobilePath('/m/production/inventory')).toBe('inventory:view');
    expect(scopeForMobilePath('/m/production/inventory/opening')).toBe('inventory:view');
    expect(scopeForMobilePath('/m/production/inventory/counts')).toBe('inventory:view');
    expect(scopeForMobilePath('/m/production/inventory/counts/abc')).toBe('inventory:view');
    expect(scopeForMobilePath('/m/production/inventory/counts/new')).toBe('inventory:manage');
  });

  it('销售二级入口与移动首页登录即可访问', () => {
    expect(scopeForMobilePath('/m/sales')).toBeNull();
    expect(scopeForMobilePath('/m')).toBeNull();
  });
});

// 移动入口 = 生效菜单项 ∩ 角色 scope（R-租户-004 + R-账号与权限-003）
describe('移动入口可见性', () => {
  it('没有扩展时任何入口都不显示（即使拥有全部 scope）', () => {
    const entries = mobileEntryVisibility(SYSTEM_ROLE_SCOPES, []);
    expect(entries.sales).toBe(false);
    expect(entries.purchase).toBe(false);
    expect(entries.production).toBe(false);
    expect(entries.finance).toBe(false);
  });

  it('扩展启用但角色无对应 scope 时不显示', () => {
    const entries = mobileEntryVisibility([], allExtensions);
    expect(entries.sales).toBe(false);
    expect(entries.purchase).toBe(false);
    expect(entries.production).toBe(false);
    expect(entries.finance).toBe(false);
  });

  it('移动入口跟随菜单项显隐：隐藏菜单项后对应入口消失', () => {
    const hiddenOrder = mobileEntryVisibility(
      SYSTEM_ROLE_SCOPES,
      allExtensions,
      settingsOf({ items: [{ key: 'order.list', sort: 10, visible: false }] }),
    );
    expect(hiddenOrder.sales).toBe(true);
    expect(hiddenOrder.salesOrder).toBe(false);
    expect(hiddenOrder.salesCustomer).toBe(true);

    const hiddenProduction = mobileEntryVisibility(
      SYSTEM_ROLE_SCOPES,
      [productionExtension],
      settingsOf({
        items: [
          { key: 'production.batches', sort: 10, visible: false },
          { key: 'production.issues', sort: 20, visible: false },
          { key: 'production.outputs', sort: 30, visible: false },
        ],
      }),
    );
    expect(hiddenProduction.productionCards).toBe(false);
    expect(hiddenProduction.inventoryCards).toBe(true);
    expect(hiddenProduction.production).toBe(true);
  });

  it('隐藏分组时其下移动入口一并隐藏', () => {
    const entries = mobileEntryVisibility(
      SYSTEM_ROLE_SCOPES,
      allExtensions,
      settingsOf({ groups: [{ key: 'finance', sort: 50, visible: false }] }),
    );
    expect(entries.finance).toBe(false);
  });
});
