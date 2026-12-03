import {
  dataScopeMetaForScope,
  type DataScopeType,
  type ResolvedDataScope,
  type ResolvedDataScopeType,
  type Scope,
} from '@mcc/shared';
import type { AuthUser } from '../../common/decorators/current-user.decorator.js';
import { problem } from '../../common/http-problem.js';

/** 入库值：可含 INHERIT */
export interface RoleDataScopeInputValue {
  type: DataScopeType;
  userIds: string[];
}

/** 角色解析结果中的范围（SELF 尚未展开为具体用户，由守卫按当前登录人展开） */
export interface RoleDataScopeResolution {
  type: ResolvedDataScopeType;
  userIds: string[];
}

export type RoleDataScopeMap = Record<string, RoleDataScopeResolution>;

const ALL: ResolvedDataScope = { type: 'ALL', userIds: [] };

/** 系统 ADMIN 不落行：所有登记资源一律 ALL。 */
export function adminDataScopeMap(scopes: readonly Scope[]): RoleDataScopeMap {
  const map: RoleDataScopeMap = {};
  for (const scope of scopes) {
    if (dataScopeMetaForScope(scope)) {
      map[scope] = { type: 'ALL', userIds: [] };
    }
  }
  return map;
}

/**
 * 业务服务读取当前用户的数据范围：
 * - 守卫已挂载时直接使用；
 * - 未挂载（内部调用 / 非 HTTP 场景）按默认值兜底，避免 fail-open。
 */
export function resolveDataScope(user: AuthUser, scope: Scope): ResolvedDataScope {
  if (user.roleCode === 'ADMIN') {
    return ALL;
  }
  const attached = user.dataScopes?.[scope];
  if (attached) {
    return attached;
  }
  const meta = dataScopeMetaForScope(scope);
  if (!meta) {
    return ALL;
  }
  const fallback: DataScopeType = meta.action.defaultType;
  if (fallback === 'SELF') {
    return { type: 'SELF', userIds: [user.userId] };
  }
  if (fallback === 'CUSTOM') {
    return { type: 'CUSTOM', userIds: [] };
  }
  if (fallback === 'INHERIT') {
    return meta.action.inheritScope
      ? resolveDataScope(user, meta.action.inheritScope)
      : ALL;
  }
  return ALL;
}

/** 当前范围涉及的用户 id；null 表示全部（不过滤）。 */
export function dataScopeOwnerIds(user: AuthUser, scope: Scope): string[] | null {
  const value = resolveDataScope(user, scope);
  if (value.type === 'ALL') {
    return null;
  }
  return value.userIds;
}

/**
 * 跨业务域读取他域数据时的范围（如订单校验客户可见性、财务汇总读取订单）：
 * - 角色未授予该 scope：返回空数组（不可见），避免按默认值 ALL 泄露；
 * - 未挂载 dataScopes（内部调用 / 单测）：退回默认值。
 */
export function grantedDataScopeOwnerIds(user: AuthUser, scope: Scope): string[] | null {
  if (user.roleCode === 'ADMIN') {
    return null;
  }
  if (user.dataScopes && !(scope in user.dataScopes)) {
    return [];
  }
  return dataScopeOwnerIds(user, scope);
}

/** 读操作行是否可见；范围外读详情由调用方返回 404。 */
export function isRowInDataScope(
  user: AuthUser,
  scope: Scope,
  ownerId: string | null | undefined,
): boolean {
  const allowed = dataScopeOwnerIds(user, scope);
  if (allowed === null) {
    return true;
  }
  return typeof ownerId === 'string' && allowed.includes(ownerId);
}

/** 写操作行校验：范围外返回 403（product/账号与权限.md R-008）。 */
export function assertRowInDataScope(  user: AuthUser,
  scope: Scope,
  ownerIds: string | Array<string | null | undefined> | null | undefined,
): void {
  const allowed = dataScopeOwnerIds(user, scope);
  if (allowed === null) {
    return;
  }
  const list = Array.isArray(ownerIds) ? ownerIds : [ownerIds];
  if (list.some((ownerId) => typeof ownerId === 'string' && allowed.includes(ownerId))) {
    return;
  }
  throw problem(403, 'DATA_SCOPE_FORBIDDEN', '当前数据范围外，无法执行此操作');
}
