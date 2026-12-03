import { Injectable } from '@nestjs/common';
import { Prisma } from '@mcc/db';
import {
  DATA_SCOPE_RESOURCES,
  SCOPE_DOMAINS,
  SYSTEM_ROLE_CODE,
  SYSTEM_ROLE_ID,
  SYSTEM_ROLE_NAME,
  SYSTEM_ROLE_SCOPES,
  dataScopeMetaForScope,
  isAssignableScope,
  isReservedRoleCode,
  isScopeDomainAvailable,
  normalizeScopeType,
  normalizeScopes,
  type DataScopeType,
  type RoleCreateInput,
  type RoleDataScopeInput,
  type RoleSummary,
  type RoleUpdateInput,
  type Scope,
  type ScopeDomainAvailability,
} from '@mcc/shared';
import { problem } from '../../common/http-problem.js';
import { currentTenantId } from '../../common/prisma-tenant.extension.js';
import { PrismaService } from '../../common/prisma.service.js';
import { RedisService } from '../../common/redis.service.js';
import { runWithTenant, TenantService } from '../tenant/index.js';
import type { PermissionCatalogDto, RoleDataScopeDto, RoleDto, RoleListDto } from './dto/role.dto.js';
import {
  adminDataScopeMap,
  type RoleDataScopeInputValue,
  type RoleDataScopeMap,
} from './data-scope.js';

// 角色管理（design/账号与权限.md §2 / §3；product/账号与权限.md R-账号与权限-006）：
// 系统 ADMIN 为全局行、只读；自定义角色按租户隔离。
// roles 是「全局行 + 租户行」混合表，不走租户扩展自动过滤，本服务的每条查询都显式带租户 / 系统条件。

const ROLE_CACHE_TTL_SECONDS = 300;

interface StoredDataScope {
  scope: string;
  scopeType: string;
  users: Array<{
    userId: string;
    user: { username: string; status: string };
  }>;
}

interface RoleRow {
  id: string;
  tenantId: string | null;
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  isMigration: boolean;
  isActive: boolean;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  permissions: Array<{ scope: string }>;
  dataScopes: StoredDataScope[];
}

export interface EffectiveRole {
  role: RoleSummary;
  permissions: Scope[];
  isActive: boolean;
  dataScopes: RoleDataScopeMap;
}

interface RoleSnapshot extends EffectiveRole {
  tenantId: string;
  version: number;
}

export interface AssignableRole extends RoleSummary {
  isMigration: boolean;
}

const roleSelect = {
  id: true,
  tenantId: true,
  code: true,
  name: true,
  description: true,
  isSystem: true,
  isMigration: true,
  isActive: true,
  version: true,
  createdAt: true,
  updatedAt: true,
  permissions: { select: { scope: true } },
  dataScopes: {
    select: {
      scope: true,
      scopeType: true,
      users: {
        select: {
          userId: true,
          user: { select: { username: true, status: true } },
        },
      },
    },
  },
} as const;

const systemSummary = (): RoleSummary => ({
  id: SYSTEM_ROLE_ID,
  code: SYSTEM_ROLE_CODE,
  name: SYSTEM_ROLE_NAME,
  isSystem: true,
});

const cacheVersionKey = (roleId: string): string => `perm:role:ver:${roleId}`;
const cacheScopesKey = (roleId: string, version: number): string =>
  `perm:role:${roleId}:${version}`;

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly tenant: TenantService,
  ) {}

  // 角色列表：系统 ADMIN + 本租户自定义角色；含已分配人数（未删除账号）
  async list(): Promise<RoleListDto> {
    const tenantId = currentTenantId();
    const [roles, counts] = await Promise.all([
      this.prisma.client.role.findMany({
        where: {
          deletedAt: null,
          OR: [{ isSystem: true, tenantId: null }, { tenantId, isSystem: false }],
        },
        select: roleSelect,
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      }),
      this.prisma.client.user.groupBy({
        by: ['roleId'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
    ]);
    const assigned = new Map(counts.map((row) => [row.roleId, row._count._all]));
    return { items: roles.map((row) => this.toDto(row, assigned.get(row.id) ?? 0)) };
  }

  // 权限目录：按领域分组的 scope 清单 + 数据范围资源 + 当前租户是否可用（角色编辑器使用）
  async catalog(): Promise<PermissionCatalogDto> {
    const active = await this.tenant.getActiveExtensions(currentTenantId());
    const activeModuleKeys = active.map((item) => item.moduleKey);
    const groups: ScopeDomainAvailability[] = SCOPE_DOMAINS.map((domain) => ({
      ...domain,
      scopes: [...domain.scopes],
      available: isScopeDomainAvailable(domain.domain, activeModuleKeys),
    }));
    return {
      groups,
      dataScopeResources: DATA_SCOPE_RESOURCES.filter((resource) =>
        isScopeDomainAvailable(resource.scopeDomain, activeModuleKeys),
      ).map((resource) => ({
        resource: resource.resource,
        label: resource.label,
        scopeDomain: resource.scopeDomain,
        scopeMode: resource.scopeMode,
        ownerField: resource.ownerField,
        parentResource: resource.parentResource,
        actions: resource.actions.map((action) => ({
          scope: action.scope,
          label: action.label,
          defaultType: action.defaultType,
          inheritScope: action.inheritScope ?? null,
        })),
      })),
    };
  }

  async create(input: RoleCreateInput): Promise<RoleDto> {
    const tenantId = currentTenantId();
    await this.assertCodeAndNameAvailable(tenantId, input.code, input.name);
    this.assertScopes(input.scopes);
    const dataScopes = await this.normalizeDataScopeInput(input.scopes, input.dataScopes);

    const created = await this.prisma.client.$transaction(async (tx) => {
      const role = await tx.role.create({
        data: {
          tenantId,
          code: input.code,
          name: input.name,
          description: input.description,
          isSystem: false,
          isMigration: false,
          isActive: input.isActive,
          version: 1,
        },
        select: roleSelect,
      });
      if (input.scopes.length > 0) {
        await tx.rolePermission.createMany({
          data: input.scopes.map((scope) => ({
            tenantId,
            roleId: role.id,
            scope,
          })),
        });
      }
      await this.writeDataScopes(tx, tenantId, role.id, dataScopes);
      return role;
    });
    await this.invalidate(created.id);
    return this.detail(created.id);
  }

  async update(id: string, input: RoleUpdateInput): Promise<RoleDto> {
    const tenantId = currentTenantId();
    const role = await this.findCustomOrThrow(id);
    if (role.name !== input.name) {
      await this.assertNameAvailable(tenantId, input.name, id);
    }
    this.assertScopes(input.scopes);
    const dataScopes = await this.normalizeDataScopeInput(input.scopes, input.dataScopes);

    await this.prisma.client.$transaction(async (tx) => {
      const updated = await tx.role.updateMany({
        where: { id, tenantId, isSystem: false, deletedAt: null },
        data: {
          name: input.name,
          description: input.description,
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        throw problem(404, 'ROLE_NOT_FOUND', '角色不存在');
      }
      await tx.rolePermission.deleteMany({ where: { roleId: id } });
      if (input.scopes.length > 0) {
        await tx.rolePermission.createMany({
          data: input.scopes.map((scope) => ({ tenantId, roleId: id, scope })),
        });
      }
      await tx.roleDataScope.deleteMany({ where: { roleId: id } });
      await this.writeDataScopes(tx, tenantId, id, dataScopes);
    });
    await this.invalidate(id);
    return this.detail(id);
  }

  // 启用 / 停用：独立于编辑表单的状态操作；系统角色不可停用
  async setStatus(id: string, isActive: boolean): Promise<RoleDto> {
    const tenantId = currentTenantId();
    await this.findCustomOrThrow(id);
    const result = await this.prisma.client.role.updateMany({
      where: { id, tenantId, isSystem: false, deletedAt: null },
      data: { isActive, version: { increment: 1 } },
    });
    if (result.count === 0) {
      throw problem(404, 'ROLE_NOT_FOUND', '角色不存在');
    }
    await this.invalidate(id);
    return this.detail(id);
  }

  // 复制：系统 ADMIN 或自定义角色 → 新的自定义角色。
  // account:manage 只归系统 ADMIN，复制 ADMIN 时剔除该 scope（其余权限完整保留）。
  async clone(id: string, input: { name: string; code: string }): Promise<RoleDto> {
    const source = await this.findAccessibleOrThrow(id);
    const scopes = (
      source.isSystem
        ? [...SYSTEM_ROLE_SCOPES]
        : normalizeScopes(source.permissions.map((permission) => permission.scope))
    ).filter(isAssignableScope);
    return this.create({
      name: input.name,
      code: input.code,
      description: source.isSystem
        ? `复制自系统角色「${source.name}」`
        : source.description,
      scopes,
      dataScopes: this.dataScopesFromRows(scopes, source.dataScopes, source.isSystem),
      isActive: true,
    });
  }

  async remove(id: string): Promise<void> {
    const tenantId = currentTenantId();
    await this.findCustomOrThrow(id);
    const assigned = await this.prisma.client.user.count({
      where: { roleId: id, deletedAt: null },
    });
    if (assigned > 0) {
      throw problem(409, 'ROLE_IN_USE', `该角色已分配给 ${assigned} 个账号，请先改派后再删除`);
    }
    await this.prisma.client.role.updateMany({
      where: { id, tenantId, isSystem: false, deletedAt: null },
      data: { deletedAt: new Date(), isActive: false, version: { increment: 1 } },
    });
    await this.prisma.client.roleDataScope.deleteMany({ where: { roleId: id } });
    await this.invalidate(id);
  }

  // 账号新建 / 改角色时校验：角色必须存在、启用、属于本租户或系统 ADMIN
  async findAssignable(roleId: string): Promise<AssignableRole> {
    const tenantId = currentTenantId();
    const role = await this.prisma.client.role.findFirst({
      where: {
        id: roleId,
        deletedAt: null,
        isActive: true,
        OR: [{ isSystem: true, tenantId: null }, { tenantId, isSystem: false }],
      },
      select: { id: true, code: true, name: true, isSystem: true, isMigration: true },
    });
    if (!role) {
      throw problem(400, 'ROLE_INVALID', '角色不存在或已停用，请重新选择');
    }
    return role;
  }

  // 有效权限解析（守卫 / 登录 / 刷新共用）：系统 ADMIN 走常量，自定义角色走 role_permissions。
  // 缓存 key 含 roleId + version；角色编辑 / 删除时删除版本键，下一次请求重新读库并取新版本。
  async resolveEffectiveRole(tenantId: string, roleId: string): Promise<EffectiveRole | null> {
    if (roleId === SYSTEM_ROLE_ID) {
      return {
        role: systemSummary(),
        permissions: [...SYSTEM_ROLE_SCOPES],
        isActive: true,
        dataScopes: adminDataScopeMap(SYSTEM_ROLE_SCOPES),
      };
    }

    const versionRaw = await this.redis
      .get(cacheVersionKey(roleId))
      .catch(() => null);
    if (versionRaw === 'none') {
      return null;
    }
    const version = versionRaw === null ? null : Number(versionRaw);
    if (version !== null && Number.isFinite(version)) {
      const cached = await this.readCache(roleId, version);
      if (cached) {
        if (cached.tenantId !== tenantId) {
          return null;
        }
        return {
          role: cached.role,
          permissions: cached.permissions,
          isActive: cached.isActive,
          dataScopes: cached.dataScopes ?? {},
        };
      }
    }

    const row = await runWithTenant(tenantId, async () =>
      this.prisma.client.role.findFirst({
        where: { id: roleId, tenantId, isSystem: false, deletedAt: null },
        select: roleSelect,
      }),
    );
    if (!row) {
      await this.redis
        .setex(cacheVersionKey(roleId), ROLE_CACHE_TTL_SECONDS, 'none')
        .catch(() => undefined);
      return null;
    }
    const permissions = normalizeScopes(row.permissions.map((permission) => permission.scope));
    const snapshot: RoleSnapshot = {
      tenantId,
      role: { id: row.id, code: row.code, name: row.name, isSystem: false },
      permissions,
      isActive: row.isActive,
      dataScopes: this.resolveRoleDataScopes(permissions, row.dataScopes),
      version: row.version,
    };
    await this.writeCache(roleId, snapshot);
    return {
      role: snapshot.role,
      permissions: snapshot.permissions,
      isActive: snapshot.isActive,
      dataScopes: snapshot.dataScopes,
    };
  }

  async invalidate(roleId: string): Promise<void> {
    await this.redis.del(cacheVersionKey(roleId)).catch(() => undefined);
  }

  // ── 内部 ─────────────────────────────────────────────────────────

  private toDto(row: RoleRow, assignedUserCount: number): RoleDto {
    const permissions = row.isSystem
      ? [...SYSTEM_ROLE_SCOPES]
      : normalizeScopes(row.permissions.map((permission) => permission.scope));
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      isSystem: row.isSystem,
      isMigration: row.isMigration,
      isActive: row.isActive,
      scopes: permissions,
      dataScopes: this.buildDataScopeDto(permissions, row.dataScopes, row.isSystem),
      assignedUserCount,
      version: row.version,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** 角色详情：系统 ADMIN 返回全部登记资源的 ALL 只读视图 */
  private buildDataScopeDto(
    granted: readonly Scope[],
    rows: readonly StoredDataScope[],
    isSystem: boolean,
  ): RoleDataScopeDto[] {
    const stored = new Map(rows.map((row) => [row.scope, row]));
    const result: RoleDataScopeDto[] = [];
    for (const scope of granted) {
      const meta = dataScopeMetaForScope(scope);
      if (!meta) {
        continue;
      }
      const row = stored.get(scope);
      const type: DataScopeType = isSystem
        ? 'ALL'
        : normalizeScopeType(
            meta.resource,
            meta.action,
            (row?.scopeType as DataScopeType | undefined) ?? meta.action.defaultType,
          );
      const users =
        type === 'CUSTOM'
          ? (row?.users ?? []).map((item) => ({
              id: item.userId,
              name: item.user.username,
              status: item.user.status === 'ACTIVE' ? 'active' : 'inactive',
            }))
          : [];
      result.push({
        scope,
        scopeType: type,
        userIds: users.map((user) => user.id),
        users,
      });
    }
    return result;
  }

  /** 解析角色数据范围（INHERIT 已归并到查看范围；SELF 不展开，由守卫按登录人展开） */
  private resolveRoleDataScopes(
    granted: readonly Scope[],
    rows: readonly StoredDataScope[],
  ): RoleDataScopeMap {
    const stored = new Map(rows.map((row) => [row.scope, row]));
    const map: RoleDataScopeMap = {};
    for (const scope of granted) {
      const meta = dataScopeMetaForScope(scope);
      if (!meta) {
        continue;
      }
      const row = stored.get(scope);
      const type = normalizeScopeType(
        meta.resource,
        meta.action,
        (row?.scopeType as DataScopeType | undefined) ?? meta.action.defaultType,
      );
      if (type === 'INHERIT') {
        continue;
      }
      map[scope] = {
        type,
        userIds: type === 'CUSTOM' ? (row?.users ?? []).map((item) => item.userId) : [],
      };
    }
    // 第二遍：INHERIT 跟随同资源的查看范围
    for (const scope of granted) {
      const meta = dataScopeMetaForScope(scope);
      if (!meta || map[scope]) {
        continue;
      }
      const row = stored.get(scope);
      const type = normalizeScopeType(
        meta.resource,
        meta.action,
        (row?.scopeType as DataScopeType | undefined) ?? meta.action.defaultType,
      );
      if (type !== 'INHERIT') {
        continue;
      }
      const inheritScope = meta.action.inheritScope;
      const inherited = inheritScope ? map[inheritScope] : undefined;
      map[scope] = inherited
        ? { type: inherited.type, userIds: [...inherited.userIds] }
        : { type: 'ALL', userIds: [] };
    }
    return map;
  }

  /** 复制角色时把源数据范围转成创建入参 */
  private dataScopesFromRows(
    granted: readonly Scope[],
    rows: readonly StoredDataScope[],
    isSystem: boolean,
  ): RoleDataScopeInput[] {
    const stored = new Map(rows.map((row) => [row.scope, row]));
    const result: RoleDataScopeInput[] = [];
    for (const scope of granted) {
      const meta = dataScopeMetaForScope(scope);
      if (!meta) {
        continue;
      }
      const row = stored.get(scope);
      const type: DataScopeType = isSystem
        ? 'ALL'
        : normalizeScopeType(
            meta.resource,
            meta.action,
            (row?.scopeType as DataScopeType | undefined) ?? meta.action.defaultType,
          );
      result.push({
        scope,
        scopeType: type,
        userIds: type === 'CUSTOM' ? (row?.users ?? []).map((item) => item.userId) : [],
      });
    }
    return result;
  }

  /** 校验并归一化提交的数据范围：只保留已授权 scope，CUSTOM 至少 1 人 */
  private async normalizeDataScopeInput(
    granted: readonly Scope[],
    input: readonly RoleDataScopeInput[],
  ): Promise<Array<{ scope: Scope } & RoleDataScopeInputValue>> {
    const grantedSet = new Set(granted);
    const inputMap = new Map(input.map((row) => [row.scope, row]));
    for (const row of input) {
      if (!grantedSet.has(row.scope)) {
        throw problem(400, 'DATA_SCOPE_SCOPE_INVALID', '数据范围包含未勾选的权限');
      }
      if (!dataScopeMetaForScope(row.scope)) {
        throw problem(400, 'DATA_SCOPE_NOT_APPLICABLE', `${row.scope} 不支持数据范围`);
      }
    }

    const customUserIds = new Set<string>();
    const result: Array<{ scope: Scope } & RoleDataScopeInputValue> = [];
    for (const scope of granted) {
      const meta = dataScopeMetaForScope(scope);
      if (!meta) {
        continue;
      }
      const provided = inputMap.get(scope);
      const type = normalizeScopeType(
        meta.resource,
        meta.action,
        provided?.scopeType ?? meta.action.defaultType,
      );
      const userIds =
        type === 'CUSTOM' ? Array.from(new Set(provided?.userIds ?? [])) : [];
      if (type === 'CUSTOM') {
        if (userIds.length === 0) {
          throw problem(400, 'DATA_SCOPE_CUSTOM_EMPTY', '指定人员至少选择 1 人');
        }
        for (const userId of userIds) {
          customUserIds.add(userId);
        }
      }
      result.push({ scope, type, userIds });
    }

    if (customUserIds.size > 0) {
      const count = await this.prisma.client.user.count({
        where: { id: { in: [...customUserIds] }, deletedAt: null },
      });
      if (count !== customUserIds.size) {
        throw problem(400, 'DATA_SCOPE_USER_INVALID', '指定人员不存在或不属于当前租户');
      }
    }
    return result;
  }

  private async writeDataScopes(
    tx: Prisma.TransactionClient,
    tenantId: string,
    roleId: string,
    rows: ReadonlyArray<{ scope: Scope } & RoleDataScopeInputValue>,
  ): Promise<void> {
    for (const row of rows) {
      const created = await tx.roleDataScope.create({
        data: {
          tenantId,
          roleId,
          scope: row.scope,
          scopeType: row.type,
        },
        select: { id: true },
      });
      if (row.type === 'CUSTOM' && row.userIds.length > 0) {
        await tx.roleDataScopeUser.createMany({
          data: row.userIds.map((userId) => ({
            tenantId,
            roleDataScopeId: created.id,
            userId,
          })),
        });
      }
    }
  }

  private async detail(id: string): Promise<RoleDto> {
    const row = await this.findAccessibleOrThrow(id);
    const assignedUserCount = await this.prisma.client.user.count({
      where: { roleId: id, deletedAt: null },
    });
    return this.toDto(row, assignedUserCount);
  }

  private async findAccessibleOrThrow(id: string): Promise<RoleRow> {
    const tenantId = currentTenantId();
    const row = await this.prisma.client.role.findFirst({
      where: {
        id,
        deletedAt: null,
        OR: [{ isSystem: true, tenantId: null }, { tenantId, isSystem: false }],
      },
      select: roleSelect,
    });
    if (!row) {
      throw problem(404, 'ROLE_NOT_FOUND', '角色不存在');
    }
    return row;
  }

  private async findCustomOrThrow(id: string): Promise<RoleRow> {
    const tenantId = currentTenantId();
    const row = await this.prisma.client.role.findFirst({
      where: { id, tenantId, isSystem: false, deletedAt: null },
      select: roleSelect,
    });
    if (!row) {
      const system = await this.prisma.client.role.findFirst({
        where: { id, isSystem: true, tenantId: null, deletedAt: null },
        select: { id: true },
      });
      if (system) {
        throw problem(403, 'SYSTEM_ROLE_READONLY', '系统管理员角色不可编辑或删除');
      }
      throw problem(404, 'ROLE_NOT_FOUND', '角色不存在');
    }
    return row;
  }

  private async assertCodeAndNameAvailable(
    tenantId: string,
    code: string,
    name: string,
  ): Promise<void> {
    if (isReservedRoleCode(code)) {
      throw problem(400, 'ROLE_CODE_RESERVED', 'ADMIN 为系统保留 code');
    }
    // 软删除的角色仍占用 code / 名称（code 创建后不可复用）
    const conflict = await this.prisma.client.role.findFirst({
      where: { tenantId, OR: [{ code }, { name }] },
      select: { code: true, name: true },
    });
    if (conflict?.code === code) {
      throw problem(409, 'ROLE_CODE_TAKEN', '角色 code 已存在');
    }
    if (conflict?.name === name) {
      throw problem(409, 'ROLE_NAME_TAKEN', '角色名称已存在');
    }
  }

  private async assertNameAvailable(tenantId: string, name: string, excludeId: string): Promise<void> {
    const conflict = await this.prisma.client.role.findFirst({
      where: { tenantId, name, id: { not: excludeId } },
      select: { id: true },
    });
    if (conflict) {
      throw problem(409, 'ROLE_NAME_TAKEN', '角色名称已存在');
    }
  }

  private assertScopes(scopes: readonly Scope[]): void {
    if (scopes.length === 0) {
      throw problem(400, 'ROLE_SCOPE_REQUIRED', '至少选择 1 个权限');
    }
    // schema 已做边界校验；这里兜底防止内部调用绕过
    if (!scopes.every(isAssignableScope)) {
      throw problem(400, 'ROLE_SCOPE_FORBIDDEN', '自定义角色不能包含账号管理权限');
    }
  }

  // 缓存结构：版本键 → 当前 version（或 none 表示角色不存在）；权限快照键 → roleId + version
  private async readCache(roleId: string, version: number): Promise<RoleSnapshot | null> {
    const raw = await this.redis
      .get(cacheScopesKey(roleId, version))
      .catch(() => null);
    if (raw === null) {
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as RoleSnapshot;
      return parsed.version === version ? parsed : null;
    } catch {
      return null;
    }
  }

  private async writeCache(roleId: string, snapshot: RoleSnapshot): Promise<void> {
    await this.redis
      .setex(cacheVersionKey(roleId), ROLE_CACHE_TTL_SECONDS, String(snapshot.version))
      .catch(() => undefined);
    await this.redis
      .setex(
        cacheScopesKey(roleId, snapshot.version),
        ROLE_CACHE_TTL_SECONDS,
        JSON.stringify(snapshot),
      )
      .catch(() => undefined);
  }
}
