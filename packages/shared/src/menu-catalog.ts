import { hasPermission, type Scope } from './auth.permissions';
import type { ModuleKey } from './module-keys';

// 菜单目录（design/平台布局.md §1.3 / product/平台布局.md R-平台布局-003）：
// 分组与菜单项的结构、默认顺序、图标 key、路由与 scope 由代码维护；
// 租户只覆盖排序与显隐，运营不可增删分组。图标 key 在 web 侧映射为具体图标组件。
export interface NavGroupDefinition {
  key: string;
  label: string;
  domain: string;
  iconKey: string;
  defaultSort: number;
}

export interface NavItemDefinition {
  key: string;
  moduleKey: ModuleKey;
  groupKey: string;
  title: string;
  /** 单菜单项模块的标题取扩展名称；多菜单项模块使用固定 title */
  useExtensionName?: boolean;
  href: string;
  scope: Scope;
  iconKey: string;
  defaultSort: number;
  /** 未来三级菜单的父节点；当前等于 groupKey */
  parentKey?: string;
}

export interface MenuNodeSetting {
  key: string;
  sort: number;
  visible: boolean;
}

export interface MenuSettings {
  groups: MenuNodeSetting[];
  items: MenuNodeSetting[];
}

export const EMPTY_MENU_SETTINGS: MenuSettings = { groups: [], items: [] };

export interface EffectiveNavItem {
  key: string;
  title: string;
  href: string;
  scope: Scope;
  iconKey: string;
  moduleKey: ModuleKey;
  groupKey: string;
}

export interface EffectiveNavGroup {
  key: string;
  label: string;
  domain: string;
  iconKey: string;
  items: EffectiveNavItem[];
}

export interface BuildMenuInput {
  activeModuleKeys: readonly string[];
  extensionNames?: Readonly<Record<string, string>>;
  /** null 表示会话尚未恢复，不做权限裁剪 */
  permissions: readonly Scope[] | null;
  settings?: MenuSettings | null;
}

export const NAV_GROUPS: readonly NavGroupDefinition[] = [
  {
    key: 'workbench',
    label: '工作台',
    domain: 'workbench',
    iconKey: 'layout-dashboard',
    defaultSort: 5,
  },
  { key: 'design', label: '设计', domain: 'packaging', iconKey: 'ruler', defaultSort: 10 },
  {
    key: 'sales',
    label: '销售',
    domain: 'order',
    iconKey: 'shopping-cart',
    defaultSort: 20,
  },
  { key: 'purchase', label: '采购', domain: 'purchase', iconKey: 'truck', defaultSort: 30 },
  {
    key: 'production',
    label: '生产',
    domain: 'production',
    iconKey: 'factory',
    defaultSort: 40,
  },
  { key: 'finance', label: '财务', domain: 'finance', iconKey: 'wallet', defaultSort: 50 },
  {
    key: 'standard',
    label: '业务管理',
    domain: 'group_standard',
    iconKey: 'landmark',
    defaultSort: 60,
  },
];

export const NAV_ITEMS: readonly NavItemDefinition[] = [
  {
    key: 'workbench.home',
    moduleKey: 'sawmill_workbench',
    groupKey: 'workbench',
    title: '经营工作台',
    href: '/admin/workbench',
    scope: 'workbench:view',
    iconKey: 'gauge',
    defaultSort: 10,
  },
  {
    key: 'packaging.list',
    moduleKey: 'packaging',
    groupKey: 'design',
    title: '包装设计',
    href: '/admin/packaging-design',
    scope: 'packaging:view',
    iconKey: 'frame',
    defaultSort: 10,
  },
  {
    key: 'order.list',
    moduleKey: 'order',
    groupKey: 'sales',
    title: '销售单',
    useExtensionName: true,
    href: '/admin/sale-orders',
    scope: 'order:view',
    iconKey: 'file-text',
    defaultSort: 10,
  },
  {
    key: 'customer.list',
    moduleKey: 'customer',
    groupKey: 'sales',
    title: '客户档案',
    useExtensionName: true,
    href: '/admin/customers',
    scope: 'customer:view',
    iconKey: 'users',
    defaultSort: 20,
  },
  {
    key: 'purchase.list',
    moduleKey: 'purchase',
    groupKey: 'purchase',
    title: '采购单',
    useExtensionName: true,
    href: '/admin/purchases',
    scope: 'purchase:view',
    iconKey: 'clipboard-list',
    defaultSort: 10,
  },
  {
    key: 'supplier.list',
    moduleKey: 'supplier',
    groupKey: 'purchase',
    title: '供应商',
    useExtensionName: true,
    href: '/admin/suppliers',
    scope: 'supplier:view',
    iconKey: 'building-2',
    defaultSort: 20,
  },
  {
    key: 'production.batches',
    moduleKey: 'production',
    groupKey: 'production',
    title: '生产批次',
    href: '/admin/production/batches',
    scope: 'production:view',
    iconKey: 'layers',
    defaultSort: 10,
  },
  {
    key: 'production.issues',
    moduleKey: 'production',
    groupKey: 'production',
    title: '原木领用',
    href: '/admin/production/issues',
    scope: 'production:view',
    iconKey: 'arrow-down-to-line',
    defaultSort: 20,
  },
  {
    key: 'production.outputs',
    moduleKey: 'production',
    groupKey: 'production',
    title: '方木产出',
    href: '/admin/production/outputs',
    scope: 'production:view',
    iconKey: 'arrow-up-from-line',
    defaultSort: 30,
  },
  {
    key: 'production.inventory',
    moduleKey: 'production',
    groupKey: 'production',
    title: '库存',
    href: '/admin/production/inventory',
    scope: 'inventory:view',
    iconKey: 'boxes',
    defaultSort: 40,
  },
  {
    key: 'production.inventory-counts',
    moduleKey: 'production',
    groupKey: 'production',
    title: '库存盘点',
    href: '/admin/production/inventory/counts',
    scope: 'inventory:view',
    iconKey: 'list-checks',
    defaultSort: 50,
  },
  {
    key: 'finance.cash',
    moduleKey: 'finance',
    groupKey: 'finance',
    title: '资金流水',
    href: '/admin/finance/cash',
    scope: 'finance:view',
    iconKey: 'arrow-left-right',
    defaultSort: 10,
  },
  {
    key: 'finance.summary',
    moduleKey: 'finance',
    groupKey: 'finance',
    title: '收支汇总',
    href: '/admin/finance/summary',
    scope: 'finance:view',
    iconKey: 'bar-chart-3',
    defaultSort: 20,
  },
  {
    key: 'standard.dashboard',
    moduleKey: 'group_standard',
    groupKey: 'standard',
    title: '数据看板',
    href: '/admin/group-standards',
    scope: 'group_standard:dashboard:view',
    iconKey: 'chart-pie',
    defaultSort: 10,
  },
  {
    key: 'standard.projects',
    moduleKey: 'group_standard',
    groupKey: 'standard',
    title: '项目台账',
    href: '/admin/group-standards/projects',
    scope: 'group_standard:project:view',
    iconKey: 'folder-kanban',
    defaultSort: 20,
  },
  {
    key: 'standard.topics',
    moduleKey: 'group_standard',
    groupKey: 'standard',
    title: '选题规划池',
    href: '/admin/group-standards/topics',
    scope: 'group_standard:topic:view',
    iconKey: 'lightbulb',
    defaultSort: 30,
  },
  {
    key: 'standard.opinions',
    moduleKey: 'group_standard',
    groupKey: 'standard',
    title: '征集意见',
    href: '/admin/group-standards/opinions',
    scope: 'group_standard:opinion:view',
    iconKey: 'message-square-text',
    defaultSort: 40,
  },
  {
    key: 'standard.members',
    moduleKey: 'group_standard',
    groupKey: 'standard',
    title: '参编单位',
    href: '/admin/group-standards/members',
    scope: 'group_standard:member:view',
    iconKey: 'handshake',
    defaultSort: 50,
  },
  {
    key: 'standard.associations',
    moduleKey: 'group_standard',
    groupKey: 'standard',
    title: '归口协会',
    href: '/admin/group-standards/associations',
    scope: 'group_standard:association:view',
    iconKey: 'library',
    defaultSort: 60,
  },
];

/** 模块的规范首页项：租户首页模式选该模块时，首页标签与登录落地都指向它。
 *  当前取目录中该模块的第一个菜单项；多菜单项模块需要指定其他首页时再补显式映射。 */
export function homeNavItemForModule(moduleKey: string): NavItemDefinition | null {
  return NAV_ITEMS.find((item) => item.moduleKey === moduleKey) ?? null;
}

export function homePathForModule(moduleKey: string): string | null {
  return homeNavItemForModule(moduleKey)?.href ?? null;
}

const groupIndex = new Map(NAV_GROUPS.map((group, index) => [group.key, index]));
const itemIndex = new Map(NAV_ITEMS.map((item, index) => [item.key, index]));

/** 生成当前租户的生效菜单：目录 + 租户设置 + 已启用模块 + 角色 scope。 */
export function buildMenu(input: BuildMenuInput): EffectiveNavGroup[] {
  const settings = input.settings ?? EMPTY_MENU_SETTINGS;
  const groupSettings = new Map(settings.groups.map((item) => [item.key, item] as const));
  const itemSettings = new Map(settings.items.map((item) => [item.key, item] as const));
  const activeModules = new Set(input.activeModuleKeys);

  const groups: EffectiveNavGroup[] = [];
  for (const group of NAV_GROUPS) {
    const groupSetting = groupSettings.get(group.key);
    if (groupSetting?.visible === false) {
      continue;
    }
    const items = NAV_ITEMS.filter((item) => {
      if (item.groupKey !== group.key) {
        return false;
      }
      // 当前只渲染两级；parentKey 与 groupKey 不一致的节点留给未来三级菜单
      if (item.parentKey && item.parentKey !== item.groupKey) {
        return false;
      }
      if (!activeModules.has(item.moduleKey)) {
        return false;
      }
      if (itemSettings.get(item.key)?.visible === false) {
        return false;
      }
      return input.permissions === null || hasPermission(input.permissions, item.scope);
    })
      .sort((left, right) => {
        const leftSort = itemSettings.get(left.key)?.sort ?? left.defaultSort;
        const rightSort = itemSettings.get(right.key)?.sort ?? right.defaultSort;
        return (
          leftSort - rightSort ||
          left.defaultSort - right.defaultSort ||
          (itemIndex.get(left.key) ?? 0) - (itemIndex.get(right.key) ?? 0)
        );
      })
      .map((item) => ({
        key: item.key,
        title:
          item.useExtensionName && input.extensionNames?.[item.moduleKey]
            ? input.extensionNames[item.moduleKey]!
            : item.title,
        href: item.href,
        scope: item.scope,
        iconKey: item.iconKey,
        moduleKey: item.moduleKey,
        groupKey: item.groupKey,
      }));
    if (items.length === 0) {
      continue;
    }
    groups.push({
      key: group.key,
      label: group.label,
      domain: group.domain,
      iconKey: group.iconKey,
      items,
    });
  }

  return groups.sort((left, right) => {
    const leftDefinition = NAV_GROUPS.find((group) => group.key === left.key)!;
    const rightDefinition = NAV_GROUPS.find((group) => group.key === right.key)!;
    const leftSort = groupSettings.get(left.key)?.sort ?? leftDefinition.defaultSort;
    const rightSort = groupSettings.get(right.key)?.sort ?? rightDefinition.defaultSort;
    return (
      leftSort - rightSort ||
      leftDefinition.defaultSort - rightDefinition.defaultSort ||
      (groupIndex.get(left.key) ?? 0) - (groupIndex.get(right.key) ?? 0)
    );
  });
}
