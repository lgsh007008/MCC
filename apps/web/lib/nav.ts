import {
  ArrowDownToLineIcon,
  ArrowLeftRightIcon,
  ArrowUpFromLineIcon,
  BarChart3Icon,
  BoxesIcon,
  Building2Icon,
  ClipboardListIcon,
  FactoryIcon,
  FileTextIcon,
  FrameIcon,
  LayersIcon,
  ListChecksIcon,
  RulerIcon,
  ScrollTextIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  TruckIcon,
  UserCogIcon,
  UsersIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  hasPermission,
  type FeatureCode,
  type Scope,
  type TenantExtensionSummary,
} from '@mcc/shared';

// 侧边菜单的静态配置（design/平台布局.md §1.3）：
// 菜单清单集中在此维护，随 `product/平台布局.md` R-平台布局-001 菜单表更新而更新。
// 菜单只登记已建领域分组；未建领域分组不列入（登记规则见 product/平台布局.md 菜单结构与领域归属）。
// 每项必须带图标（折叠为图标栏时只显示图标，见 product/平台布局.md 整体布局）。
// 图标全局不重复：各业务分组、各菜单项之间不得复用同一图标（分组与其子项尤其不能同图标）。
// 菜单项声明 scope 与 feature：壳按「feature ∩ scope」过滤（product/账号与权限.md R-账号与权限-003）。

export interface NavItem {
  title: string;
  /** 折叠为图标栏时显示的图标（必填） */
  icon: LucideIcon;
  /** 页面入口 */
  href?: string;
  /** 访问该页面所需的 scope；为空表示登录即可见 */
  scope?: Scope;
  /** 所属可售功能；功能未开通时入口隐藏（基础功能可不填） */
  feature?: FeatureCode;
}

export interface NavGroup {
  label: string;
  domain: string;
  /** 分组图标（边栏折叠为图标栏时显示，点击可折叠/展开该组） */
  icon: LucideIcon;
  items: NavItem[];
}

// 设计分组（包装设计）已随 packaging 迁入租户扩展（ADR-017）：
// 静态菜单不再保留任何业务入口，全部分组由租户扩展动态生成（design/租户.md §6.5）。
export const navGroups: NavGroup[] = [];

// 平台机制页面：不占侧边业务分组，入口在顶栏头像下拉（product/平台布局.md 权限可见性）
export const platformNavItems: NavItem[] = [
  { title: '账号管理', icon: UserCogIcon, href: '/admin/users', scope: 'account:manage', feature: 'account' },
  { title: '角色管理', icon: ShieldCheckIcon, href: '/admin/roles', scope: 'account:manage', feature: 'account' },
  { title: '审计日志', icon: ScrollTextIcon, href: '/admin/audit-logs', scope: 'audit:view', feature: 'audit' },
];

// 租户扩展的菜单元数据（design/租户.md §6.5）：代码侧登记 module_key → 分组与菜单项；
// 名称、顺序与可见性由租户扩展定义与运营菜单设置决定。
// 一个模块可对应多个菜单项（如生产与库存 5 项、财务 2 项）；单菜单项模块的标题取扩展名称。
export const EXTENSION_NAV: Record<
  string,
  {
    groupLabel: string;
    groupDomain: string;
    groupIcon: LucideIcon;
    items: NavItem[];
  }
> = {
  packaging: {
    groupLabel: '设计',
    groupDomain: 'packaging',
    groupIcon: RulerIcon,
    items: [
      { title: '包装设计', icon: FrameIcon, href: '/admin/packaging-design', scope: 'packaging:view' },
    ],
  },
  order: {
    groupLabel: '销售',
    groupDomain: 'order',
    groupIcon: ShoppingCartIcon,
    items: [
      { title: '销售单', icon: FileTextIcon, href: '/admin/sale-orders', scope: 'order:view' },
    ],
  },
  customer: {
    groupLabel: '销售',
    groupDomain: 'order',
    groupIcon: ShoppingCartIcon,
    items: [
      { title: '客户档案', icon: UsersIcon, href: '/admin/customers', scope: 'customer:view' },
    ],
  },
  purchase: {
    groupLabel: '采购',
    groupDomain: 'purchase',
    groupIcon: TruckIcon,
    items: [
      { title: '采购单', icon: ClipboardListIcon, href: '/admin/purchases', scope: 'purchase:view' },
    ],
  },
  supplier: {
    groupLabel: '采购',
    groupDomain: 'purchase',
    groupIcon: TruckIcon,
    items: [
      { title: '供应商', icon: Building2Icon, href: '/admin/suppliers', scope: 'supplier:view' },
    ],
  },
  production: {
    groupLabel: '生产',
    groupDomain: 'production',
    groupIcon: FactoryIcon,
    items: [
      { title: '生产批次', icon: LayersIcon, href: '/admin/production/batches', scope: 'production:view' },
      { title: '原木领用', icon: ArrowDownToLineIcon, href: '/admin/production/issues', scope: 'production:view' },
      { title: '方木产出', icon: ArrowUpFromLineIcon, href: '/admin/production/outputs', scope: 'production:view' },
      { title: '库存', icon: BoxesIcon, href: '/admin/production/inventory', scope: 'inventory:view' },
      { title: '库存盘点', icon: ListChecksIcon, href: '/admin/production/inventory/counts', scope: 'inventory:view' },
    ],
  },
  finance: {
    groupLabel: '财务',
    groupDomain: 'finance',
    groupIcon: WalletIcon,
    items: [
      { title: '资金流水', icon: ArrowLeftRightIcon, href: '/admin/finance/cash', scope: 'finance:view' },
      { title: '收支汇总', icon: BarChart3Icon, href: '/admin/finance/summary', scope: 'finance:view' },
    ],
  },
};

// 按「feature ∩ permissions」过滤侧边菜单：功能未开通或角色无 scope 均隐藏；无可见项的分组不渲染。
// permissions 为 null 表示尚未取得有效权限（登录 / 刷新响应未到），此时不做权限裁剪。
// 租户扩展在静态菜单之后追加；没有扩展定义的租户不会出现对应入口。
export function visibleNavGroups(
  permissions: readonly Scope[] | null,
  features: readonly FeatureCode[] | null = null,
  extensions: readonly TenantExtensionSummary[] | null = null,
): NavGroup[] {
  const featureOn = (feature?: FeatureCode): boolean =>
    !feature || features === null || features.includes(feature);
  const groups = navGroups.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => (!item.scope || hasPermission(permissions, item.scope)) && featureOn(item.feature),
    ),
  }));
  const byLabel = new Map(groups.map((group) => [group.label, group]));

  // 分组内菜单顺序按运营菜单设置（扩展 defaultSort，服务端已按设置覆盖并排序）；
  // 未配置排序的扩展回退代码侧 EXTENSION_NAV 登记顺序，保证落地页与图标栏次序稳定。
  const extensionByModule = new Map(
    (extensions ?? []).map((extension) => [extension.moduleKey, extension] as const),
  );
  const orderedModuleKeys = (extensions ?? []).length
    ? (extensions ?? []).map((extension) => extension.moduleKey)
    : Object.keys(EXTENSION_NAV);
  for (const moduleKey of orderedModuleKeys) {
    const meta = EXTENSION_NAV[moduleKey];
    const extension = extensionByModule.get(moduleKey);
    if (!meta || !extension) {
      continue;
    }
    const items = meta.items
      .filter((item) => !item.scope || hasPermission(permissions, item.scope))
      .map((item) => ({
        ...item,
        // 单菜单项模块（订单 / 客户 / 采购 / 供应商）用扩展名称作为菜单标题；
        // 多菜单项模块（生产与库存 / 财务）保留代码侧固定标题。
        title: meta.items.length === 1 ? extension.name : item.title,
      }));
    if (items.length === 0) {
      continue;
    }
    let group = byLabel.get(meta.groupLabel);
    if (!group) {
      group = {
        label: meta.groupLabel,
        domain: meta.groupDomain,
        icon: meta.groupIcon,
        items: [],
      };
      groups.push(group);
      byLabel.set(meta.groupLabel, group);
    }
    group.items.push(...items);
  }

  // 分组顺序固定（设计 → 销售 → 采购 → 生产 → 财务），运营排序只影响分组内菜单；
  // 未知分组排在最后，避免新增模块打乱既有分组次序。
  const GROUP_ORDER = ['设计', '销售', '采购', '生产', '财务'];
  const groupRank = (label: string): number => {
    const index = GROUP_ORDER.indexOf(label);
    return index === -1 ? GROUP_ORDER.length : index;
  };
  return groups
    .filter((group) => group.items.length > 0)
    .sort((a, b) => groupRank(a.label) - groupRank(b.label));
}

/** 租户配置的默认落地（R-租户-005）：模块标识 → 该模块第一个有权限的菜单。
 *  模块未启用、被运营隐藏或当前账号无权限时返回 null，由调用方回首页。 */
export function defaultLandingPath(
  defaultModuleKey: string | null,
  permissions: readonly string[] | null,
  extensions: readonly TenantExtensionSummary[] | null,
): string | null {
  if (!defaultModuleKey) {
    return null;
  }
  if (!(extensions ?? []).some((item) => item.moduleKey === defaultModuleKey)) {
    return null;
  }
  const meta = EXTENSION_NAV[defaultModuleKey];
  const item = meta?.items.find(
    (entry) => !entry.scope || hasPermission(permissions, entry.scope),
  );
  return item?.href ?? null;
}

/** 路径 → 所需可售功能（前端路由裁剪；服务端 FeatureGuard 仍是最终边界）。
 *  ADR-017：业务模块（含包装设计）不再有 feature 门，由租户扩展 module 门与 scope 守卫兜底，
 *  业务路径一律返回 null；仅账号与审计两个平台能力参与 feature 裁剪。 */
export function featureForPath(pathname: string): FeatureCode | null {
  if (pathname.startsWith('/admin/audit-logs')) {
    return 'audit';
  }
  if (pathname.startsWith('/admin/users')) {
    return 'account';
  }
  if (pathname.startsWith('/admin/roles')) {
    return 'account';
  }
  return null;
}

export interface NavMatch {
  groupLabel: string;
  itemTitle: string;
  itemHref?: string;
}

/** 按当前路径反查面包屑（分组 / 菜单项标题）；子路径归到所属菜单项。
 *  最长 href 优先：父子路径同前缀时只匹配最具体的一项（design/平台布局.md §1.3）。 */
export function findNavByPath(pathname: string, groups: readonly NavGroup[] = navGroups): NavMatch | null {
  const candidates: Array<{ groupLabel: string; item: NavItem }> = [];
  for (const group of groups) {
    for (const item of group.items) {
      if (item.href && (pathname === item.href || pathname.startsWith(`${item.href}/`))) {
        candidates.push({ groupLabel: group.label, item });
      }
    }
  }
  for (const item of platformNavItems) {
    if (item.href && (pathname === item.href || pathname.startsWith(`${item.href}/`))) {
      candidates.push({ groupLabel: '系统', item });
    }
  }
  if (candidates.length === 0) {
    return null;
  }
  candidates.sort((a, b) => (b.item.href?.length ?? 0) - (a.item.href?.length ?? 0));
  const best = candidates[0]!;
  return { groupLabel: best.groupLabel, itemTitle: best.item.title, itemHref: best.item.href };
}

/** 移动入口可见性（R-租户-004 + R-账号与权限-003）：
 *  租户是否开通业务模块由扩展决定，角色能否访问由 scope 决定，两者正交；
 *  入口 = 对应扩展已启用 ∩ 对应 scope。extensions 为 null 表示会话尚未恢复。 */
export interface MobileEntryVisibility {
  sales: boolean;
  salesOrder: boolean;
  salesCustomer: boolean;
  purchase: boolean;
  purchaseOrders: boolean;
  purchaseSuppliers: boolean;
  production: boolean;
  productionCards: boolean;
  inventoryCards: boolean;
  finance: boolean;
}

export function mobileEntryVisibility(
  permissions: readonly Scope[] | null,
  extensions: readonly TenantExtensionSummary[] | null,
): MobileEntryVisibility {
  const enabled = new Set((extensions ?? []).map((item) => item.moduleKey));
  const can = (scope: Scope): boolean => hasPermission(permissions, scope);

  const salesOrder = enabled.has('order') && can('order:view');
  const salesCustomer = enabled.has('customer') && can('customer:view');
  const purchaseOrders = enabled.has('purchase') && can('purchase:view');
  const purchaseSuppliers = enabled.has('supplier') && can('supplier:view');
  // 生产与库存同属 production 扩展（R-租户-004），库存页也受该模块闸门约束
  const productionCards = enabled.has('production') && can('production:view');
  const inventoryCards = enabled.has('production') && can('inventory:view');
  const finance = enabled.has('finance') && can('finance:view');

  return {
    sales: salesOrder || salesCustomer,
    salesOrder,
    salesCustomer,
    purchase: purchaseOrders || purchaseSuppliers,
    purchaseOrders,
    purchaseSuppliers,
    production: productionCards || inventoryCards,
    productionCards,
    inventoryCards,
    finance,
  };
}

/** 移动 Web 路径 → 所需 scope（与 PC 共用同一套权限，不按端拆分；服务端守卫仍是最终边界） */
const MOBILE_MANAGE_PATHS: Array<[RegExp, Scope]> = [
  [/^\/m\/sale-orders\/(new|[^/]+\/edit)$/, 'order:manage'],
  [/^\/m\/customers\/(new|[^/]+\/edit)$/, 'customer:manage'],
  [/^\/m\/purchase\/orders\/(new|[^/]+\/edit)$/, 'purchase:manage'],
  [/^\/m\/purchase\/suppliers\/(new|[^/]+\/edit)$/, 'supplier:manage'],
  [/^\/m\/production\/issues\/(new|[^/]+\/edit)$/, 'production:manage'],
  [/^\/m\/production\/outputs\/(new|[^/]+\/edit)$/, 'production:manage'],
  [/^\/m\/production\/inventory\/counts\/new$/, 'inventory:manage'],
  [/^\/m\/finance\/cash\/(new|[^/]+\/edit)$/, 'finance:manage'],
];

export function scopeForMobilePath(pathname: string): Scope | null {
  for (const [pattern, scope] of MOBILE_MANAGE_PATHS) {
    if (pattern.test(pathname)) {
      return scope;
    }
  }
  if (pathname.startsWith('/m/sale-orders')) {
    return 'order:view';
  }
  if (pathname.startsWith('/m/customers')) {
    return 'customer:view';
  }
  // 销售二级入口本身只做分发，卡片的可见性由页面内 useCan 裁剪
  if (pathname === '/m/sales') {
    return null;
  }
  if (pathname.startsWith('/m/purchase/orders') || pathname === '/m/purchase') {
    return 'purchase:view';
  }
  if (pathname.startsWith('/m/purchase/suppliers')) {
    return 'supplier:view';
  }
  if (pathname === '/m/production') {
    return null;
  }
  if (pathname.startsWith('/m/production/batches')) {
    return 'production:view';
  }
  if (pathname.startsWith('/m/production/issues')) {
    return 'production:view';
  }
  if (pathname.startsWith('/m/production/outputs')) {
    return 'production:view';
  }
  if (pathname.startsWith('/m/production/inventory')) {
    return 'inventory:view';
  }
  if (pathname.startsWith('/m/finance')) {
    return 'finance:view';
  }
  return null;
}

/** 路径 → 所需 scope（前端路由裁剪；服务端守卫仍是最终边界） */
export function scopeForPath(pathname: string): Scope | null {
  if (pathname === '/admin/users') {
    return 'account:manage';
  }
  if (pathname.startsWith('/admin/roles')) {
    return 'account:manage';
  }
  if (pathname.startsWith('/admin/audit-logs')) {
    return 'audit:view';
  }
  if (pathname.startsWith('/admin/purchases')) {
    return /^\/admin\/purchases\/(new|[^/]+\/edit)$/.test(pathname)
      ? 'purchase:manage'
      : 'purchase:view';
  }
  if (pathname.startsWith('/admin/suppliers')) {
    return /^\/admin\/suppliers\/(new|[^/]+\/edit)$/.test(pathname)
      ? 'supplier:manage'
      : 'supplier:view';
  }
  if (pathname.startsWith('/admin/sale-orders')) {
    return /^\/admin\/sale-orders\/(new|[^/]+\/edit)$/.test(pathname)
      ? 'order:manage'
      : 'order:view';
  }
  if (pathname.startsWith('/admin/customers')) {
    return /^\/admin\/customers\/(new|[^/]+\/edit)$/.test(pathname)
      ? 'customer:manage'
      : 'customer:view';
  }
  if (pathname.startsWith('/admin/packaging-design')) {
    return pathname === '/admin/packaging-design/new' ? 'packaging:manage' : 'packaging:view';
  }
  if (pathname.startsWith('/admin/production/batches')) {
    return 'production:view';
  }
  if (pathname.startsWith('/admin/production/issues')) {
    return /^\/admin\/production\/issues\/(new|[^/]+\/edit)$/.test(pathname)
      ? 'production:manage'
      : 'production:view';
  }
  if (pathname.startsWith('/admin/production/outputs')) {
    return /^\/admin\/production\/outputs\/(new|[^/]+\/edit)$/.test(pathname)
      ? 'production:manage'
      : 'production:view';
  }
  if (pathname.startsWith('/admin/production/inventory')) {
    return pathname === '/admin/production/inventory/counts/new'
      ? 'inventory:manage'
      : 'inventory:view';
  }
  if (pathname.startsWith('/admin/finance')) {
    return 'finance:view';
  }
  return null;
}