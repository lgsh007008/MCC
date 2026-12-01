import { describe, expect, it } from 'vitest';
import {
  MIGRATION_ROLE_TEMPLATES,
  SYSTEM_ROLE_SCOPES,
  type TenantExtensionSummary,
} from '@mcc/shared';
import {
  EXTENSION_NAV,
  defaultLandingPath,
  findNavByPath,
  mobileEntryVisibility,
  navGroups,
  platformNavItems,
  scopeForMobilePath,
  scopeForPath,
  visibleNavGroups,
} from './nav';

// 业务菜单全部由租户扩展生成（design/租户.md §6.5）：
// 每个模块登记自己的分组与菜单项，登录 / 刷新响应下发启用中的扩展清单。
const extensionOf = (
  moduleKey: string,
  name: string,
  defaultSort: number,
): TenantExtensionSummary => ({
  id: `ext-${moduleKey}`,
  extensionCode: `tn00001_${moduleKey}`,
  moduleKey,
  name,
  status: 'active',
  defaultGroup: '',
  defaultSort,
  note: '',
});

const orderExtension = extensionOf('order', '销售单', 10);
const customerExtension = extensionOf('customer', '客户档案', 20);
const purchaseExtension = extensionOf('purchase', '采购单', 10);
const supplierExtension = extensionOf('supplier', '供应商', 20);
const productionExtension = extensionOf('production', '生产与库存', 10);
const financeExtension = extensionOf('finance', '财务', 10);
const packagingExtension = extensionOf('packaging', '包装设计', 10);
const allExtensions = [
  orderExtension,
  customerExtension,
  purchaseExtension,
  supplierExtension,
  productionExtension,
  financeExtension,
  packagingExtension,
];

// 菜单配置约定（design/平台布局.md §1.3）：图标全局不重复——
// 各业务分组、各菜单项之间复用同一图标会让折叠图标栏无法区分，分组与其子项尤其不能同图标。
describe('导航图标', () => {
  it('分组与菜单项的图标互不重复', () => {
    const extensionGroups = new Map(
      Object.values(EXTENSION_NAV).map((meta) => [meta.groupLabel, meta.groupIcon] as const),
    );
    const icons = [
      ...navGroups.flatMap((group) => [group.icon, ...group.items.map((item) => item.icon)]),
      ...extensionGroups.values(),
      ...Object.values(EXTENSION_NAV).flatMap((meta) => meta.items.map((item) => item.icon)),
      ...platformNavItems.map((item) => item.icon),
    ];
    expect(new Set(icons).size).toBe(icons.length);
  });
});

// 登录默认落地（R-租户-005）：只认启用中的扩展 + 当前账号权限，任一不满足即回首页。
describe('登录默认落地', () => {
  it('未配置或模块未启用时回首页', () => {
    expect(defaultLandingPath(null, SYSTEM_ROLE_SCOPES, allExtensions)).toBeNull();
    expect(defaultLandingPath('packaging', SYSTEM_ROLE_SCOPES, [])).toBeNull();
  });

  it('命中启用模块时取该模块第一个有权限的菜单', () => {
    expect(defaultLandingPath('packaging', SYSTEM_ROLE_SCOPES, allExtensions)).toBe(
      '/admin/packaging-design',
    );
    expect(defaultLandingPath('production', SYSTEM_ROLE_SCOPES, [productionExtension])).toBe(
      '/admin/production/batches',
    );
  });

  it('账号缺该模块权限时回首页', () => {
    expect(defaultLandingPath('order', ['customer:view'], [orderExtension])).toBeNull();
  });
});

// 菜单按角色有效权限裁剪（product/账号与权限.md R-账号与权限-003）
describe('菜单可见性', () => {
  it('无扩展时没有任何菜单；六模块 + 包装设计扩展全开时共 12 项', () => {
    expect(visibleNavGroups(SYSTEM_ROLE_SCOPES).flatMap((group) => group.items)).toHaveLength(0);
    const all = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, allExtensions);
    expect(all.flatMap((group) => group.items)).toHaveLength(12);
    expect(all.find((group) => group.label === '销售')?.items.map((item) => item.title)).toEqual([
      '销售单',
      '客户档案',
    ]);
  });

  it('扩展菜单顺序按运营设置的 defaultSort 排列，而非代码登记顺序', () => {
    const groups = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, [
      extensionOf('customer', '客户档案', 5),
      extensionOf('order', '销售单', 10),
    ]);
    expect(groups.find((group) => group.label === '销售')?.items.map((item) => item.title)).toEqual([
      '客户档案',
      '销售单',
    ]);
  });

  it('工人没有客户权限：无订单扩展时无可见菜单，有扩展时只看到销售单', () => {
    const worker = MIGRATION_ROLE_TEMPLATES.find((role) => role.code === 'WORKER')!;
    expect(visibleNavGroups(worker.scopes)).toEqual([]);
    const groups = visibleNavGroups(worker.scopes, null, [orderExtension]);
    expect(groups.map((group) => group.label)).toEqual(['销售']);
    expect(groups[0]?.items.map((item) => item.title)).toEqual(['销售单']);
  });

  it('扩展入口按 scope 裁剪：无 order:view 时不渲染销售单', () => {
    const groups = visibleNavGroups(['customer:view'] as const, null, [
      orderExtension,
      customerExtension,
    ]);
    expect(groups.flatMap((group) => group.items).some((item) => item.title === '销售单')).toBe(false);
    expect(
      groups.flatMap((group) => group.items).some((item) => item.title === '客户档案'),
    ).toBe(true);
  });

  it('多菜单项模块按模块登记项展开：生产 5 项、财务 2 项', () => {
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

  it('财务看到设计、销售、采购、生产与财务，看不到账号管理（账号管理不在侧边菜单）', () => {
    const finance = MIGRATION_ROLE_TEMPLATES.find((role) => role.code === 'FINANCE')!;
    expect(visibleNavGroups(finance.scopes, null, allExtensions).map((group) => group.label)).toEqual([
      '设计',
      '销售',
      '采购',
      '生产',
      '财务',
    ]);
  });

  it('包装设计在独立的「设计」分组（随 packaging 扩展出现）', () => {
    const design = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, [packagingExtension]).find(
      (group) => group.label === '设计',
    );
    expect(design?.items.map((item) => item.title)).toEqual(['包装设计']);
    expect(design?.items[0]?.href).toBe('/admin/packaging-design');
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

  it('扩展菜单参与高亮与面包屑', () => {
    const groups = visibleNavGroups(SYSTEM_ROLE_SCOPES, null, [orderExtension]);
    expect(findNavByPath('/admin/sale-orders/new', groups)).toEqual({
      groupLabel: '销售',
      itemTitle: '销售单',
      itemHref: '/admin/sale-orders',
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
    expect(findNavByPath('/admin/production/outputs', groups)?.itemHref).toBe(
      '/admin/production/outputs',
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

// 移动入口 = 租户扩展启用 ∩ 角色 scope（R-租户-004 + R-账号与权限-003）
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

  it('销售入口按 order / customer 扩展分别裁剪', () => {
    const onlyOrder = mobileEntryVisibility(SYSTEM_ROLE_SCOPES, [orderExtension]);
    expect(onlyOrder.sales).toBe(true);
    expect(onlyOrder.salesOrder).toBe(true);
    expect(onlyOrder.salesCustomer).toBe(false);

    const onlyCustomer = mobileEntryVisibility(['customer:view'], [
      orderExtension,
      customerExtension,
    ]);
    expect(onlyCustomer.sales).toBe(true);
    expect(onlyCustomer.salesOrder).toBe(false);
    expect(onlyCustomer.salesCustomer).toBe(true);
  });

  it('采购入口按 purchase / supplier 扩展分别裁剪', () => {
    const entries = mobileEntryVisibility(['supplier:view'], [
      purchaseExtension,
      supplierExtension,
    ]);
    expect(entries.purchase).toBe(true);
    expect(entries.purchaseOrders).toBe(false);
    expect(entries.purchaseSuppliers).toBe(true);
  });

  it('生产入口同时受 production 扩展与两个 scope 约束', () => {
    const inventoryOnly = mobileEntryVisibility(['inventory:view'], [productionExtension]);
    expect(inventoryOnly.production).toBe(true);
    expect(inventoryOnly.productionCards).toBe(false);
    expect(inventoryOnly.inventoryCards).toBe(true);

    const productionOnly = mobileEntryVisibility(['production:view'], [productionExtension]);
    expect(productionOnly.productionCards).toBe(true);
    expect(productionOnly.inventoryCards).toBe(false);

    // 财务只读生产单据：未启用 production 扩展时入口不出现
    expect(mobileEntryVisibility(['production:view'], []).production).toBe(false);
  });

  it('资金入口受 finance 扩展与 finance:view 约束', () => {
    expect(mobileEntryVisibility(['finance:view'], [financeExtension]).finance).toBe(true);
    expect(mobileEntryVisibility(['finance:view'], []).finance).toBe(false);
    expect(mobileEntryVisibility(['order:view'], [financeExtension]).finance).toBe(false);
  });

  it('工人只有订单查看权限：有订单扩展时只出现销售入口', () => {
    const worker = MIGRATION_ROLE_TEMPLATES.find((role) => role.code === 'WORKER')!;
    const entries = mobileEntryVisibility(worker.scopes, allExtensions);
    expect(entries.sales).toBe(true);
    expect(entries.salesOrder).toBe(true);
    expect(entries.salesCustomer).toBe(false);
    expect(entries.purchase).toBe(false);
    expect(entries.finance).toBe(false);
  });
});
