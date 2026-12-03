import { Injectable } from '@nestjs/common';
import { Prisma } from '@mcc/db';
import { hash } from '@node-rs/argon2';
import type {
  UserCreateInput,
  UserListQuery,
  UserNameInput,
  UserPhoneInput,
  UserResetPasswordInput,
  UserRoleInput,
  UserStatusInput,
} from '@mcc/shared';
import { SYSTEM_ROLE_ID, isOverQuota } from '@mcc/shared';
import { problem } from '../../common/http-problem.js';
import { currentTenantId } from '../../common/prisma-tenant.extension.js';
import { PrismaService } from '../../common/prisma.service.js';
import { TenantService } from '../tenant/index.js';
import type { UserDto, UserListDto, UserOptionListDto } from './dto/user.dto.js';
import { RolesService, type AssignableRole } from './roles.service.js';

// 账号管理（design/账号与权限.md §2、§3）：
// user 表归 auth 模块；本服务只做账号 CRUD 与管理员保护，权限由控制器 @RequireScopes 控制。
// 一个用户一个角色（roleId）；roles 表由 RolesService 统一校验归属与可用性。

const ACTIVE = 'ACTIVE';
const INACTIVE = 'INACTIVE';

// 旧枚举迁移期双写（design/账号与权限.md §8）：稳定后删除
type LegacyRole = 'ADMIN' | 'SALES' | 'FINANCE' | 'WORKER';

type RoleRef = {
  id: string;
  code: string;
  name: string;
  isSystem: boolean;
};

type UserRow = {
  id: string;
  username: string;
  phone: string | null;
  status: string;
  createdAt: Date;
  roleRecord: RoleRef;
};

const userSelect = {
  id: true,
  username: true,
  phone: true,
  status: true,
  createdAt: true,
  roleRecord: { select: { id: true, code: true, name: true, isSystem: true } },
} as const;

const toDto = (row: UserRow): UserDto => ({
  id: row.id,
  username: row.username,
  phone: row.phone,
  role: row.roleRecord,
  status: row.status === ACTIVE ? 'active' : 'inactive',
  createdAt: row.createdAt.toISOString(),
});

// 旧角色枚举口径：系统 ADMIN 写 ADMIN；迁移角色保留原 code；其他自定义角色按最小权限写 WORKER，
// 仅供回滚期旧代码使用（新代码一律读 roleId）。
const legacyRoleOf = (role: AssignableRole): LegacyRole => {
  if (role.isSystem) {
    return 'ADMIN';
  }
  if (role.code === 'SALES' || role.code === 'FINANCE' || role.code === 'WORKER') {
    return role.code;
  }
  return 'WORKER';
};

// 全局唯一手机号冲突与租户内姓名冲突都返回 409；按 Prisma 的冲突字段区分提示。
const uniqueConflict = (error: unknown): 'phone' | 'username' | null => {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
    return null;
  }
  const target = error.meta?.target;
  const fields = Array.isArray(target) ? target.map(String) : [String(target ?? '')];
  if (fields.some((field) => field.includes('phone'))) {
    return 'phone';
  }
  if (fields.some((field) => field.includes('username'))) {
    return 'username';
  }
  return null;
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantService,
    private readonly roles: RolesService,
  ) {}

  async list(query: UserListQuery): Promise<UserListDto> {
    const where: Prisma.UserWhereInput = { deletedAt: null };
    if (query.keyword) {
      where.OR = [
        { username: { contains: query.keyword, mode: 'insensitive' } },
        { phone: { contains: query.keyword } },
      ];
    }
    const [total, rows, used, maxAccounts] = await Promise.all([
      this.prisma.client.user.count({ where }),
      this.prisma.client.user.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: userSelect,
      }),
      // 额度口径：未删除账号数（含停用），与筛选无关
      this.prisma.client.user.count({ where: { deletedAt: null } }),
      this.tenants.getQuota(currentTenantId()),
    ]);
    return { total, items: rows.map(toDto), quota: { used, maxAccounts } };
  }

  // 只读用户目录（design/账号与权限.md §3）：业务模块负责人选择器使用；
  // 只返回启用账号 id + 姓名，不返回手机号 / 角色，避免业务模块直读 users 表。
  async options(): Promise<UserOptionListDto> {
    const rows = await this.prisma.client.user.findMany({
      where: { deletedAt: null, status: ACTIVE },
      orderBy: { username: 'asc' },
      take: 500,
      select: { id: true, username: true },
    });
    return { items: rows.map((row) => ({ id: row.id, name: row.username })) };
  }

  async create(input: UserCreateInput): Promise<UserDto> {
    await this.assertQuota();
    const role = await this.roles.findAssignable(input.roleId);
    const existing = await this.prisma.client.user.findFirst({
      where: { username: input.username },
      select: { id: true, deletedAt: true },
    });
    if (existing && existing.deletedAt === null) {
      throw problem(409, 'USERNAME_TAKEN', '姓名已存在');
    }
    try {
      const created = await this.prisma.client.user.create({
        data: {
          tenantId: currentTenantId(),
          username: input.username,
          phone: input.phone,
          passwordHash: await hash(input.password),
          role: legacyRoleOf(role),
          roleId: role.id,
          status: ACTIVE,
          mustChangePassword: true,
        },
        select: userSelect,
      });
      return toDto(created);
    } catch (error) {
      // 并发创建时唯一约束兜底：手机号跨租户全局唯一，姓名租户内唯一。
      const conflict = uniqueConflict(error);
      if (conflict === 'phone') {
        throw problem(409, 'PHONE_TAKEN', '手机号已被使用');
      }
      if (conflict === 'username') {
        throw problem(409, 'USERNAME_TAKEN', '姓名已存在');
      }
      throw error;
    }
  }

  async updatePhone(id: string, input: UserPhoneInput): Promise<UserDto> {
    await this.findTarget(id);
    try {
      const result = await this.prisma.client.user.updateMany({
        where: { id },
        data: { phone: input.phone },
      });
      if (result.count === 0) {
        throw problem(404, 'NOT_FOUND', '账号不存在');
      }
    } catch (error) {
      if (uniqueConflict(error) === 'phone') {
        throw problem(409, 'PHONE_TAKEN', '手机号已被使用');
      }
      throw error;
    }
    // 登录标识变更后旧会话必须重新登录
    await this.revokeRefreshTokens(id);
    return this.reload(id);
  }

  async updateName(id: string, input: UserNameInput): Promise<UserDto> {
    await this.findTarget(id);
    try {
      const result = await this.prisma.client.user.updateMany({
        where: { id },
        data: { username: input.username },
      });
      if (result.count === 0) {
        throw problem(404, 'NOT_FOUND', '账号不存在');
      }
    } catch (error) {
      if (uniqueConflict(error) === 'username') {
        throw problem(409, 'USERNAME_TAKEN', '姓名已存在');
      }
      throw error;
    }
    // 姓名只用于展示，不是登录标识，不撤销刷新令牌；本人改名后前端主动刷新一次会话。
    return this.reload(id);
  }

  async setStatus(id: string, input: UserStatusInput, actorId: string): Promise<UserDto> {
    if (input.status === 'inactive') {
      if (id === actorId) {
        throw problem(400, 'SELF_INACTIVE', '不能停用自己');
      }
      // 管理员停用与改角色共用同一把租户级串行锁，避免并发下同时越过「最后一个管理员」校验
      await this.prisma.client.$transaction(async (tx) => {
        await this.lockAdminChanges(tx);
        const target = await tx.user.findFirst({
          where: { id, deletedAt: null },
          select: {
            id: true,
            status: true,
            roleRecord: { select: { isSystem: true } },
          },
        });
        if (!target) {
          throw problem(404, 'NOT_FOUND', '账号不存在');
        }
        if (target.roleRecord.isSystem && target.status === ACTIVE) {
          const activeAdmins = await tx.user.count({
            where: { roleId: SYSTEM_ROLE_ID, status: ACTIVE, deletedAt: null },
          });
          if (activeAdmins <= 1) {
            throw problem(400, 'LAST_ADMIN', '至少保留一个启用状态的管理员');
          }
        }
        const result = await tx.user.updateMany({
          where: { id },
          data: { status: INACTIVE },
        });
        if (result.count === 0) {
          throw problem(404, 'NOT_FOUND', '账号不存在');
        }
      });
      await this.revokeRefreshTokens(id);
      return this.reload(id);
    }

    await this.findTarget(id);
    const result = await this.prisma.client.user.updateMany({
      where: { id },
      data: { status: ACTIVE },
    });
    if (result.count === 0) {
      throw problem(404, 'NOT_FOUND', '账号不存在');
    }
    return this.reload(id);
  }

  async setRole(id: string, input: UserRoleInput, actorId: string): Promise<UserDto> {
    // 管理员不能修改自己的角色：单管理员场景下从根上避免「自降级后无人管理」
    if (id === actorId) {
      throw problem(400, 'SELF_ROLE_CHANGE', '不能修改自己的角色，请由其他管理员调整');
    }
    await this.findTarget(id);
    const nextRole = await this.roles.findAssignable(input.roleId);
    // 事务内加租户级锁并复查管理员数量：同一租户的管理员变更串行执行
    await this.prisma.client.$transaction(async (tx) => {
      await this.lockAdminChanges(tx);
      const current = await tx.user.findFirst({
        where: { id, deletedAt: null },
        select: {
          status: true,
          roleRecord: { select: { isSystem: true } },
        },
      });
      if (!current) {
        throw problem(404, 'NOT_FOUND', '账号不存在');
      }
      if (
        current.roleRecord.isSystem &&
        current.status === ACTIVE &&
        !nextRole.isSystem
      ) {
        const activeAdmins = await tx.user.count({
          where: { roleId: SYSTEM_ROLE_ID, status: ACTIVE, deletedAt: null },
        });
        if (activeAdmins <= 1) {
          throw problem(400, 'LAST_ADMIN', '至少保留一个启用状态的管理员');
        }
      }
      const result = await tx.user.updateMany({
        where: { id },
        data: {
          roleId: nextRole.id,
          role: legacyRoleOf(nextRole),
          // 改角色使旧访问令牌立即失效（design/账号与权限.md §4）
          permissionEpoch: { increment: 1 },
        },
      });
      if (result.count === 0) {
        throw problem(404, 'NOT_FOUND', '账号不存在');
      }
    });
    await this.revokeRefreshTokens(id);
    return this.reload(id);
  }

  async resetPassword(id: string, input: UserResetPasswordInput): Promise<void> {
    await this.findTarget(id);
    const result = await this.prisma.client.user.updateMany({
      where: { id },
      data: {
        passwordHash: await hash(input.password),
        mustChangePassword: true,
      },
    });
    if (result.count === 0) {
      throw problem(404, 'NOT_FOUND', '账号不存在');
    }
    await this.revokeRefreshTokens(id);
  }

  private async findTarget(id: string): Promise<{
    id: string;
    status: string;
    roleRecord: { id: string; isSystem: boolean };
  }> {
    const target = await this.prisma.client.user.findUnique({
      where: { id },
      select: {
        id: true,
        tenantId: true,
        status: true,
        deletedAt: true,
        roleRecord: { select: { id: true, isSystem: true } },
      },
    });
    if (!target || target.deletedAt !== null) {
      throw problem(404, 'NOT_FOUND', '账号不存在');
    }
    return target;
  }

  // 额度校验（design/租户.md §3 / design/账号与权限.md §6）：
  // 新建后账号数（未删除，含停用）将超过套餐额度即拒绝；平台账号不在本表，天然不计入。
  private async assertQuota(): Promise<void> {
    const [accountCount, maxAccounts] = await Promise.all([
      this.prisma.client.user.count({ where: { deletedAt: null } }),
      this.tenants.getQuota(currentTenantId()),
    ]);
    if (isOverQuota(accountCount + 1, maxAccounts)) {
      throw problem(
        409,
        'QUOTA_EXCEEDED',
        `账号数已达套餐上限（${maxAccounts}），请联系平台运营调整套餐`,
      );
    }
  }

  private async reload(id: string): Promise<UserDto> {
    const row = await this.prisma.client.user.findFirst({
      where: { id, deletedAt: null },
      select: userSelect,
    });
    if (!row) {
      throw problem(404, 'NOT_FOUND', '账号不存在');
    }
    return toDto(row);
  }

  // 管理员变更的租户级串行锁（ADR-016 / R-账号与权限-006）：
  // 锁随事务结束自动释放；同一租户的改角色与停用串行执行，避免并发下同时越过最后管理员校验。
  private async lockAdminChanges(tx: Prisma.TransactionClient): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`mcc:admin-guard:${currentTenantId()}`}))`;
  }

  private async revokeRefreshTokens(userId: string): Promise<void> {
    await this.prisma.client.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
