import {
  moveByKey,
  sortByDefaultOrder,
  sortByEffectiveOrder,
  withNormalizedSort,
} from './menu-order';

// 菜单设置表单（design/租户.md §7 / design/平台布局.md §1.3）：
// 只渲染当前租户可用模块的菜单节点；表单仍保留完整目录，
// 保存时全量提交并保留未渲染节点的排序与显隐。

export interface MenuViewItem {
  key: string;
  title: string;
  moduleKey: string;
  moduleActive: boolean;
  href: string;
  scope: string;
  defaultSort: number;
  sort: number;
  visible: boolean;
}

export interface MenuViewGroup {
  key: string;
  label: string;
  defaultSort: number;
  sort: number;
  visible: boolean;
  items: MenuViewItem[];
}

export interface MenuView {
  groups: MenuViewGroup[];
}

export interface MenuItemForm {
  key: string;
  title: string;
  moduleKey: string;
  moduleActive: boolean;
  moduleAvailable: boolean;
  href: string;
  scope: string;
  defaultSort: number;
  visible: boolean;
}

export interface MenuGroupForm {
  key: string;
  label: string;
  defaultSort: number;
  visible: boolean;
  items: MenuItemForm[];
}

/** 已启用模块始终展示，避免注册表可用性调整后把在用菜单藏掉。 */
const isItemAvailable = (item: MenuItemForm): boolean =>
  item.moduleActive || item.moduleAvailable;

export function isMenuGroupShown(group: MenuGroupForm): boolean {
  return group.items.some(isItemAvailable);
}

export function enabledMenuItems(group: MenuGroupForm): MenuItemForm[] {
  return group.items.filter((item) => item.moduleActive);
}

export function pendingMenuItems(group: MenuGroupForm): MenuItemForm[] {
  return group.items.filter((item) => !item.moduleActive && isItemAvailable(item));
}

// 组内固定顺序：已启用项 → 可用未启用项 → 不可用项
const arrangeItems = (items: MenuItemForm[]): MenuItemForm[] => [
  ...items.filter((item) => item.moduleActive),
  ...items.filter((item) => !item.moduleActive && isItemAvailable(item)),
  ...items.filter((item) => !isItemAvailable(item)),
];

// 分组固定顺序：有可用项的分组 → 全部不可用的分组
const arrangeGroups = (groups: MenuGroupForm[]): MenuGroupForm[] => [
  ...groups.filter(isMenuGroupShown),
  ...groups.filter((group) => !isMenuGroupShown(group)),
];

export function buildMenuForm(
  view: MenuView,
  availableModules: ReadonlySet<string>,
): MenuGroupForm[] {
  const groups = sortByEffectiveOrder(view.groups).map((group) => ({
    key: group.key,
    label: group.label,
    defaultSort: group.defaultSort,
    visible: group.visible,
    items: arrangeItems(
      sortByEffectiveOrder(group.items).map((item) => ({
        key: item.key,
        title: item.title,
        moduleKey: item.moduleKey,
        moduleActive: item.moduleActive,
        moduleAvailable: item.moduleActive || availableModules.has(item.moduleKey),
        href: item.href,
        scope: item.scope,
        defaultSort: item.defaultSort,
        visible: item.visible,
      })),
    ),
  }));
  return arrangeGroups(groups);
}

export function reorderMenuGroups(
  form: readonly MenuGroupForm[],
  activeKey: string,
  overKey: string,
): MenuGroupForm[] | null {
  const shown = form.filter(isMenuGroupShown);
  const hidden = form.filter((group) => !isMenuGroupShown(group));
  const next = moveByKey(shown, activeKey, overKey);
  return next ? [...next, ...hidden] : null;
}

export function reorderMenuItems(
  form: readonly MenuGroupForm[],
  groupKey: string,
  activeKey: string,
  overKey: string,
): MenuGroupForm[] | null {
  const target = form.find((group) => group.key === groupKey);
  if (!target) {
    return null;
  }
  const next = moveByKey(enabledMenuItems(target), activeKey, overKey);
  if (!next) {
    return null;
  }
  return form.map((group) =>
    group.key === groupKey
      ? {
          ...group,
          items: [...next, ...group.items.filter((item) => !item.moduleActive)],
        }
      : group,
  );
}

export function restoreDefaultMenuForm(form: readonly MenuGroupForm[]): MenuGroupForm[] {
  const groups = sortByDefaultOrder(form).map((group) => ({
    ...group,
    visible: true,
    items: arrangeItems(sortByDefaultOrder(group.items)).map((item) => ({
      ...item,
      visible: true,
    })),
  }));
  return arrangeGroups(groups);
}

export interface MenuSettingsBody {
  groups: Array<{ key: string; sort: number; visible: boolean }>;
  items: Array<{ key: string; sort: number; visible: boolean }>;
}

export function toMenuSettingsBody(form: readonly MenuGroupForm[]): MenuSettingsBody {
  return {
    groups: withNormalizedSort(form).map(({ key, sort, visible }) => ({
      key,
      sort,
      visible,
    })),
    items: form.flatMap((group) =>
      withNormalizedSort(group.items).map(({ key, sort, visible }) => ({
        key,
        sort,
        visible,
      })),
    ),
  };
}
