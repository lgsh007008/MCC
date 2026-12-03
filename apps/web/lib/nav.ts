import {
  ArrowDownToLineIcon,
  ArrowLeftRightIcon,
  ArrowUpFromLineIcon,
  BarChart3Icon,
  BoxesIcon,
  Building2Icon,
  ChartPieIcon,
  ClipboardListIcon,
  FactoryIcon,
  FileTextIcon,
  FolderKanbanIcon,
  FrameIcon,
  GaugeIcon,
  HandshakeIcon,
  LandmarkIcon,
  LayersIcon,
  LayoutDashboardIcon,
  LibraryIcon,
  LightbulbIcon,
  ListChecksIcon,
  MessageSquareTextIcon,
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
  homeNavItemForModule,
  buildMenu,
  type FeatureCode,
  type MenuSettings,
  type ModuleKey,
  type Scope,
  type TenantExtensionSummary,
} from '@mcc/shared';

// 侧边菜单的渲染配置（design/平台布局.md §1.3）：
// 结构与默认顺序在共享层 NAV_GROUPS / NAV_ITEMS；本文件只负责图标 key → 组件映射与渲染形状。
// 菜单项必须带图标（折叠为图标栏时只显示图标）；图标全局不重复。

export interface NavItem {
  /** 共享目录中的稳定 key；平台机制页可空 */
  key?: string;
  title: string;
  /** 折叠为图标栏时显示的图标（必填） */
  icon: LucideIcon;
  /** 页面入口 */
  href?: string;
  /** 访问该页面所需的 scope；为空表示登录即可见 */
  scope?: Scope;
  /** 所属可售功能；功能未开通时入口隐藏（基础功能可不填） */
  feature?: FeatureCode;
  /** 业务菜单项所属模块与分组（平台机制页为空） */
  moduleKey?: ModuleKey;
  groupKey?: string;
}

export interface NavGroup {
  /** 共享目录中的稳定分组 key */
  key: string;
  label: string;
  domain: string;
  /** 分组图标（边栏折叠为图标栏时显示，点击可折叠/展开该组） */
  icon: LucideIcon;
  items: NavItem[];
}

const NAV_ICONS: Record<string, LucideIcon> = {
  'layout-dashboard': LayoutDashboardIcon,
  gauge: GaugeIcon,
  ruler: RulerIcon,
  'shopping-cart': ShoppingCartIcon,
  truck: TruckIcon,
  factory: FactoryIcon,
  wallet: WalletIcon,
  frame: FrameIcon,
  'file-text': FileTextIcon,
  users: UsersIcon,
  'clipboard-list': ClipboardListIcon,
  'building-2': Building2Icon,
  layers: LayersIcon,
  'arrow-down-to-line': ArrowDownToLineIcon,
  'arrow-up-from-line': ArrowUpFromLineIcon,
  boxes: BoxesIcon,
  'list-checks': ListChecksIcon,
  'arrow-left-right': ArrowLeftRightIcon,
  'bar-chart-3': BarChart3Icon,
  landmark: LandmarkIcon,
  'chart-pie': ChartPieIcon,
  'folder-kanban': FolderKanbanIcon,
  lightbulb: LightbulbIcon,
  'message-square-text': MessageSquareTextIcon,
  handshake: HandshakeIcon,
  library: LibraryIcon,
};

const iconOf = (iconKey: string): LucideIcon => NAV_ICONS[iconKey] ?? FrameIcon;

// 静态菜单仅保留平台机制之外的空集；业务菜单全部由共享目录 + 租户设置生成。
export const navGroups: NavGroup[] = [];

// 平台机制页面：不占侧边业务分组，入口在顶栏头像下拉（product/平台布局.md 权限可见性）
export const platformNavItems: NavItem[] = [
  { title: '账号管理', icon: UserCogIcon, href: '/admin/users', scope: 'account:manage', feature: 'account' },
  { title: '角色管理', icon: ShieldCheckIcon, href: '/admin/roles', scope: 'account:manage', feature: 'account' },
  { title: '审计日志', icon: ScrollTextIcon, href: '/admin/audit-logs', scope: 'audit:view', feature: 'audit' },
];

// 生效菜单 = 共享目录 + 租户菜单设置 + 已启用模块 + 角色 scope。
// permissions 为 null 表示尚未取得有效权限（登录 / 刷新响应未到），此时不做权限裁剪。
export function visibleNavGroups(
  permissions: readonly Scope[] | null,
  features: readonly FeatureCode[] | null = null,
  extensions: readonly TenantExtensionSummary[] | null = null,
  menuSettings: MenuSettings | null = null,
): NavGroup[] {
  const featureOn = (feature?: FeatureCode): boolean =>
    !feature || features === null || features.includes(feature);
  const staticGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => (!item.scope || hasPermission(permissions, item.scope)) && featureOn(item.feature),
      ),
    }))
    .filter((group) => group.items.length > 0);

  const extensionNames: Record<string, string> = {};
  for (const extension of extensions ?? []) {
    extensionNames[extension.moduleKey] = extension.name;
  }
  const dynamicGroups = buildMenu({
    activeModuleKeys: (extensions ?? []).map((extension) => extension.moduleKey),
    extensionNames,
    permissions,
    settings: menuSettings,
  }).map((group) => ({
    key: group.key,
    label: group.label,
    domain: group.domain,
    icon: iconOf(group.iconKey),
    items: group.items.map((item) => ({
      key: item.key,
      title: item.title,
      icon: iconOf(item.iconKey),
      href: item.href,
      scope: item.scope,
      moduleKey: item.moduleKey,
      groupKey: item.groupKey,
    })),
  }));

  // 静态菜单已清空；合并逻辑保留，未来平台业务分组可继续在此追加。
  return [...staticGroups, ...dynamicGroups];
}

/** 通用首页路径：首页模式的兜底页，也是 `/admin` 别名。 */
export const GENERIC_HOME_PATH = '/admin';

/** 首页标签兜底标题（R-平台布局-005）：自定义名为空、模块不可用或无权限时使用。 */
export const HOME_TITLE = '首页';

/** 租户首页目标（R-平台布局-005 / R-租户-005）：
 *  MODULE 模式下取该模块的规范首页项；模块未启用或当前账号无页面权限时回退通用首页。
 *  首页目标不受菜单显隐影响——首页入口由配置决定，不因菜单设置被隐藏而失效。 */
export function resolveHomePath(
  homeMode: 'generic' | 'module',
  homeModuleKey: string | null,
  permissions: readonly Scope[] | null,
  extensions: readonly TenantExtensionSummary[] | null,
): string {
  if (homeMode !== 'module' || !homeModuleKey) {
    return GENERIC_HOME_PATH;
  }
  if (
    !(extensions ?? []).some(
      (item) => item.moduleKey === homeModuleKey && item.status === 'active',
    )
  ) {
    return GENERIC_HOME_PATH;
  }
  const item = homeNavItemForModule(homeModuleKey);
  if (!item) {
    return GENERIC_HOME_PATH;
  }
  if (permissions !== null && !hasPermission(permissions, item.scope)) {
    return GENERIC_HOME_PATH;
  }
  return item.href;
}

/** 首页标签标题（R-租户-005 / R-平台布局-005）：
 *  运营自定义名 > 模块显示名（单菜单项模块取扩展名称） > 「首页」。
 *  与 resolveHomePath 使用同一套可用性判断：模块未启用、无规范首页项或无权限时回「首页」。 */
export function resolveHomeTitle(
  customTitle: string | null | undefined,
  homeMode: 'generic' | 'module',
  homeModuleKey: string | null,
  permissions: readonly Scope[] | null,
  extensions: readonly TenantExtensionSummary[] | null,
): string {
  const custom = customTitle?.trim();
  if (custom) {
    return custom;
  }
  if (homeMode !== 'module' || !homeModuleKey) {
    return HOME_TITLE;
  }
  const extension = (extensions ?? []).find(
    (item) => item.moduleKey === homeModuleKey && item.status === 'active',
  );
  const item = homeNavItemForModule(homeModuleKey);
  if (!extension || !item) {
    return HOME_TITLE;
  }
  if (permissions !== null && !hasPermission(permissions, item.scope)) {
    return HOME_TITLE;
  }
  if (item.useExtensionName) {
    const name = extension.name.trim();
    if (name) {
      return name;
    }
  }
  return item.title.trim() || HOME_TITLE;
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
  menuSettings: MenuSettings | null = null,
): MobileEntryVisibility {
  if (permissions === null) {
    return {
      sales: false,
      salesOrder: false,
      salesCustomer: false,
      purchase: false,
      purchaseOrders: false,
      purchaseSuppliers: false,
      production: false,
      productionCards: false,
      inventoryCards: false,
      finance: false,
    };
  }

  const groups = visibleNavGroups(permissions, null, extensions, menuSettings);
  const keys = new Set(groups.flatMap((group) => group.items.map((item) => item.key)));
  const has = (key: string): boolean => keys.has(key);

  const salesOrder = has('order.list');
  const salesCustomer = has('customer.list');
  const purchaseOrders = has('purchase.list');
  const purchaseSuppliers = has('supplier.list');
  const productionCards =
    has('production.batches') || has('production.issues') || has('production.outputs');
  const inventoryCards = has('production.inventory') || has('production.inventory-counts');
  const finance = has('finance.cash') || has('finance.summary');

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
  if (pathname.startsWith('/admin/workbench')) {
    return 'workbench:view';
  }
  if (pathname.startsWith('/admin/group-standards/associations')) {
    return 'group_standard:association:view';
  }
  if (pathname.startsWith('/admin/group-standards/members')) {
    return 'group_standard:member:view';
  }
  if (pathname.startsWith('/admin/group-standards/opinions')) {
    return 'group_standard:opinion:view';
  }
  if (pathname.startsWith('/admin/group-standards/topics')) {
    return 'group_standard:topic:view';
  }
  if (pathname.startsWith('/admin/group-standards/projects')) {
    return 'group_standard:project:view';
  }
  if (pathname.startsWith('/admin/group-standards')) {
    return 'group_standard:dashboard:view';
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