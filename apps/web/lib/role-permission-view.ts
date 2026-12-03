import {
  NAV_GROUPS,
  NAV_ITEMS,
  isAssignableScope,
  normalizeScopes,
  type Scope,
  type ScopeDomainAvailability,
} from '@mcc/shared';
import { platformNavItems } from './nav';

// 角色权限页面视图（product/账号与权限.md R-账号与权限-006；design/账号与权限.md §7）：
// 权限仍按 scope 集合保存，本文件只负责把权限目录映射成「按侧边菜单分组」的展示行。
// 同一 view / manage 对合并为一行；多菜单项共用同一权限时合并并标记 shared；
// 动作级权限（团标阶段 / 导入导出 / 附件、材料毛利）挂到所属页面行，不单独成块；
// 平台页归「系统权限」；未开通域不产出任何行。

export interface PermissionColumn {
  scope: Scope;
  label: string;
}

export interface PermissionAction {
  scope: Scope;
  label: string;
}

export interface PagePermissionRow {
  /** 稳定 key：权限对的基础标识（如 production）或其余单条权限的 scope */
  key: string;
  /** 行标题：页面名并列 / 「域 · 权限名」 */
  title: string;
  /** 覆盖的菜单项标题；空表示非页面权限 */
  pages: string[];
  /** 多个菜单项共用同一权限 */
  shared: boolean;
  /** 行内全部权限均不可分配给自定义角色（如 account:manage） */
  systemOnly: boolean;
  columns: PermissionColumn[];
  /** 挂在该页面上的动作级权限（如阶段推进、导入导出、附件） */
  actions: PermissionAction[];
}

export interface PagePermissionSection {
  key: string;
  label: string;
  rows: PagePermissionRow[];
}

/** 动作级权限 → 所属菜单项 key；用于把无独立菜单项的能力挂回页面行。 */
const ACTION_SCOPE_PAGE: Partial<Record<Scope, string>> = {
  'group_standard:project:import': 'standard.projects',
  'group_standard:project:export': 'standard.projects',
  'group_standard:document:upload': 'standard.projects',
  'group_standard:document:delete': 'standard.projects',
  'group_standard:topic:approve': 'standard.topics',
  'group_standard:opinion:import': 'standard.opinions',
  'group_standard:opinion:export': 'standard.opinions',
  'group_standard:member:export': 'standard.members',
  'profit:view': 'order.list',
};

const SYSTEM_SECTION_KEY = 'system';
const SYSTEM_SECTION_LABEL = '系统权限';
const OTHER_SECTION_KEY = 'other';
const OTHER_SECTION_LABEL = '其他权限';

interface CatalogEntry {
  domainLabel: string;
  label: string;
  scope: Scope;
}

const scopeBase = (scope: Scope): string => {
  if (scope.endsWith(':view')) {
    return scope.slice(0, -':view'.length);
  }
  if (scope.endsWith(':manage')) {
    return scope.slice(0, -':manage'.length);
  }
  return scope;
};

const scopeOrder = (scope: Scope): number => {
  if (scope.endsWith(':view')) {
    return 0;
  }
  if (scope.endsWith(':manage')) {
    return 1;
  }
  return 2;
};

/** 当前租户可用的权限目录：只保留 available 域，按 scope 建索引 */
function availableCatalog(domains: readonly ScopeDomainAvailability[]): Map<Scope, CatalogEntry> {
  const catalog = new Map<Scope, CatalogEntry>();
  for (const domain of domains) {
    if (!domain.available) {
      continue;
    }
    for (const item of domain.scopes) {
      catalog.set(item.scope, {
        domainLabel: domain.label,
        label: item.label,
        scope: item.scope,
      });
    }
  }
  return catalog;
}

function makeRow(
  base: string,
  entries: readonly CatalogEntry[],
  pageTitles: readonly string[],
  actions: readonly PermissionAction[],
): PagePermissionRow {
  const ordered = [...entries].sort((left, right) => scopeOrder(left.scope) - scopeOrder(right.scope));
  const single = ordered.length === 1 ? ordered[0]! : null;
  // 单条权限的列名：页面 / 域用「查看 / 全部」，动作级用「允许」，避免与行标题重复
  const singleLabel = (scope: Scope): string => {
    if (scope.endsWith(':view')) {
      return '查看';
    }
    if (scope.endsWith(':manage')) {
      return '全部';
    }
    return '允许';
  };
  const columns: PermissionColumn[] = ordered.map((entry) => ({
    scope: entry.scope,
    label: ordered.length > 1 ? entry.label : singleLabel(entry.scope),
  }));
  const title =
    pageTitles.length > 0
      ? pageTitles.join(' / ')
      : single && single.scope.endsWith(':view')
        ? single.domainLabel
        : `${ordered[0]!.domainLabel} · ${ordered[0]!.label}`;
  const allPermissions = [...columns, ...actions];
  return {
    key: base,
    title,
    pages: [...pageTitles],
    shared: pageTitles.length > 1,
    systemOnly: allPermissions.every((item) => !isAssignableScope(item.scope)),
    columns,
    actions: [...actions],
  };
}

/** 生成「按页面」视图：侧边分组 → 权限行，动作级权限随所属页面展示。 */
export function buildPagePermissionSections(
  domains: readonly ScopeDomainAvailability[],
): PagePermissionSection[] {
  const catalog = availableCatalog(domains);
  const orderedNav = [...NAV_GROUPS]
    .sort((left, right) => left.defaultSort - right.defaultSort)
    .flatMap((group) =>
      NAV_ITEMS.filter((item) => item.groupKey === group.key).sort(
        (left, right) => left.defaultSort - right.defaultSort,
      ),
    );

  const used = new Set<Scope>();
  const sections: PagePermissionSection[] = [];
  const usedBases = new Set<string>();

  // 先按菜单项 key 归集动作级权限，行生成时直接挂载
  const actionsByPageKey = new Map<string, PermissionAction[]>();
  for (const [scope, pageKey] of Object.entries(ACTION_SCOPE_PAGE) as Array<[Scope, string]>) {
    const entry = catalog.get(scope);
    if (!entry) {
      continue;
    }
    const label = scope.endsWith(':view') ? entry.domainLabel : entry.label;
    const list = actionsByPageKey.get(pageKey) ?? [];
    list.push({ scope, label });
    actionsByPageKey.set(pageKey, list);
    used.add(scope);
  }

  for (const group of [...NAV_GROUPS].sort((left, right) => left.defaultSort - right.defaultSort)) {
    const rows: PagePermissionRow[] = [];
    const items = NAV_ITEMS.filter((item) => item.groupKey === group.key).sort(
      (left, right) => left.defaultSort - right.defaultSort,
    );
    for (const item of items) {
      const base = scopeBase(item.scope);
      if (usedBases.has(base)) {
        continue;
      }
      const entries = [...catalog.values()].filter((entry) => scopeBase(entry.scope) === base);
      if (entries.length === 0) {
        continue;
      }
      usedBases.add(base);
      const pageTitles = orderedNav
        .filter((nav) => entries.some((entry) => entry.scope === nav.scope))
        .map((nav) => nav.title);
      rows.push(makeRow(base, entries, pageTitles, actionsByPageKey.get(item.key) ?? []));
      for (const entry of entries) {
        used.add(entry.scope);
      }
    }
    if (rows.length > 0) {
      sections.push({ key: group.key, label: group.label, rows });
    }
  }

  const systemRows: PagePermissionRow[] = [];
  for (const item of platformNavItems) {
    const scope = item.scope;
    if (!scope) {
      continue;
    }
    const base = scopeBase(scope);
    if (usedBases.has(base)) {
      continue;
    }
    const entries = [...catalog.values()].filter((entry) => scopeBase(entry.scope) === base);
    if (entries.length === 0) {
      continue;
    }
    usedBases.add(base);
    const pageTitles = platformNavItems
      .filter((nav) => nav.scope && entries.some((entry) => entry.scope === nav.scope))
      .map((nav) => nav.title);
    systemRows.push(makeRow(base, entries, pageTitles, []));
    for (const entry of entries) {
      used.add(entry.scope);
    }
  }
  if (systemRows.length > 0) {
    sections.push({ key: SYSTEM_SECTION_KEY, label: SYSTEM_SECTION_LABEL, rows: systemRows });
  }

  // 兜底：未归类的可用 scope 仍要可见，避免新增权限在页面上无声消失
  const otherRows: PagePermissionRow[] = [];
  for (const domain of domains) {
    if (!domain.available) {
      continue;
    }
    for (const item of domain.scopes) {
      if (used.has(item.scope)) {
        continue;
      }
      otherRows.push(
        makeRow(
          item.scope,
          [{ domainLabel: domain.label, label: item.label, scope: item.scope }],
          [],
          [],
        ),
      );
      used.add(item.scope);
    }
  }
  if (otherRows.length > 0) {
    sections.push({ key: OTHER_SECTION_KEY, label: OTHER_SECTION_LABEL, rows: otherRows });
  }

  return sections;
}

/** 分组内可分配的 scope（排除系统专属），含挂载的动作权限 */
export function pageSectionScopes(section: PagePermissionSection): Scope[] {
  const scopes = new Set<Scope>();
  for (const row of section.rows) {
    for (const column of row.columns) {
      if (isAssignableScope(column.scope)) {
        scopes.add(column.scope);
      }
    }
    for (const action of row.actions) {
      if (isAssignableScope(action.scope)) {
        scopes.add(action.scope);
      }
    }
  }
  return normalizeScopes([...scopes]);
}

/** 全选 / 清空：勾选补齐整组，取消移除整组；manage 与 view 一并处理，系统专属不参与。 */
export function setScopesChecked(
  scopes: readonly Scope[],
  targets: readonly Scope[],
  checked: boolean,
): Scope[] {
  const assignable = targets.filter(isAssignableScope);
  if (checked) {
    return normalizeScopes([...scopes, ...assignable]);
  }
  const remove = new Set<Scope>(assignable);
  return normalizeScopes(scopes.filter((scope) => !remove.has(scope)));
}
