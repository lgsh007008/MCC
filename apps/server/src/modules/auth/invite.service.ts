import { Injectable } from '@nestjs/common';
import { Prisma } from '@mcc/db';
import { createHash, randomBytes } from 'node:crypto';
import { hash as hashPassword } from '@node-rs/argon2';
import type { InviteCreateInput, JoinInput } from '@mcc/shared';
import { problem } from '../../common/http-problem.js';
import { currentTenantId } from '../../common/prisma-tenant.extension.js';
import { PrismaService } from '../../common/prisma.service.js';
import { runWithTenant, TenantBrandingService } from '../tenant/index.js';
import { AuthService, type LoginResult } from './auth.service.js';
import type {
  JoinContextDto,
  TenantInviteCreatedDto,
  TenantInviteDto,
} from './dto/invite.dto.js';

// 员工邀请加入（R-账号与权限-007 / design/账号与权限.md §10）：
// 管理员生成绑定角色的邀请链接（只存 token 哈希），员工凭链接自行设置姓名 / 手机号 / 密码加入。
// 链接按当前访问站点的路径式地址生成（/join?token=...），主站与租户子域均可打开，
// 不写死子域、不依赖基域配置；未配置子域时邀请仍可用。
// tenant_invites 为全局表（GLOBAL_MODELS），本服务所有读写显式带 tenantId。

const INVITE_INVALID_MESSAGE = '邀请链接无效或已过期，请联系管理员';
const DAY_MS = 24 * 60 * 60 * 1000;

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

// 旧角色枚举迁移期双写（design/账号与权限.md §8）：邀请只能绑定自定义角色，按最小权限兜底。
const legacyRoleOf = (code: string): 'ADMIN' | 'SALES' | 'FINANCE' | 'WORKER' =>
  code === 'SALES' || code === 'FINANCE' || code === 'WORKER' ? code : 'WORKER';

type InviteRole = {
  id: string;
  code: string;
  name: string;
  isSystem: boolean;
  isActive: boolean;
  deletedAt: Date | null;
  tenantId: string | null;
};

type InviteRow = {
  id: string;
  tenantId: string;
  expiresAt: Date;
  maxUses: number;
  usedCount: number;
  status: string;
};

type LoadedInvite = {
  invite: InviteRow;
  role: InviteRole;
  tenant: { id: string; status: string };
};

const inviteStatusOf = (row: { status: string; expiresAt: Date }): string => {
  if (row.status === 'ACTIVE' && row.expiresAt <= new Date()) {
    return 'expired';
  }
  return row.status === 'ACTIVE'
    ? 'active'
    : row.status === 'USED'
      ? 'used'
      : row.status === 'REVOKED'
        ? 'revoked'
        : 'expired';
};

const uniqueConflictOf = (error: unknown): 'phone' | 'username' | null => {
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
export class InviteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly branding: TenantBrandingService,
  ) {}

  // ── 管理员邀请管理（/users/invites，account:manage）────────────────

  async list(): Promise<TenantInviteDto[]> {
    const tenantId = currentTenantId();
    const rows = await this.prisma.client.tenantInvite.findMany({
      where: { tenantId },
      select: {
        id: true,
        createdAt: true,
        expiresAt: true,
        maxUses: true,
        usedCount: true,
        status: true,
        createdBy: true,
        role: { select: { id: true, code: true, name: true, isSystem: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    const creatorIds = [...new Set(rows.map((row) => row.createdBy))];
    const creators =
      creatorIds.length > 0
        ? await this.prisma.client.user.findMany({
            where: { id: { in: creatorIds } },
            select: { id: true, username: true },
          })
        : [];
    const nameById = new Map(creators.map((user) => [user.id, user.username]));

    return rows.map((row) => ({
      id: row.id,
      role: row.role,
      createdByName: nameById.get(row.createdBy) ?? '',
      expiresAt: row.expiresAt.toISOString(),
      status: inviteStatusOf(row),
      usedCount: row.usedCount,
      maxUses: row.maxUses,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async create(
    input: InviteCreateInput,
    actorId: string,
    origin: string,
  ): Promise<TenantInviteCreatedDto> {
    const tenantId = currentTenantId();
    const tenant = await this.prisma.client.tenant.findUnique({
      where: { id: tenantId },
      select: { subdomain: true },
    });
    // 已配置子域时优先给出品牌化地址；未配置基域 / 子域时回退为当前访问站点，
    // 保证无域名阶段邀请仍可用（路径式 /join?token=...，主站与子域都能打开）。
    const base = this.branding.buildTenantOrigin(tenant?.subdomain) ?? origin;
    const role = await this.findInvitableRole(tenantId, input.roleId);
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + input.expiresInDays * DAY_MS);

    const created = await this.prisma.client.tenantInvite.create({
      data: {
        tenantId,
        tokenHash: sha256(token),
        roleId: role.id,
        expiresAt,
        maxUses: 1,
        usedCount: 0,
        status: 'ACTIVE',
        createdBy: actorId,
      },
      select: { id: true },
    });

    return {
      id: created.id,
      url: `${base}/join?token=${token}`,
      expiresAt: expiresAt.toISOString(),
      role: { id: role.id, code: role.code, name: role.name, isSystem: false },
    };
  }

  async revoke(id: string): Promise<void> {
    const tenantId = currentTenantId();
    const existing = await this.prisma.client.tenantInvite.findFirst({
      where: { id, tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw problem(404, 'NOT_FOUND', '邀请不存在');
    }
    await this.prisma.client.tenantInvite.updateMany({
      where: { id, tenantId },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
  }

  // ── 公开加入（/auth/join-context、/auth/join）──────────────────────

  async joinContext(token: string): Promise<JoinContextDto> {
    const { invite, role, tenant } = await this.loadInvite(token);
    const branding = await this.branding.getPublicBrandingById(tenant.id);
    return {
      ...branding,
      roleName: role.name,
      expiresAt: invite.expiresAt.toISOString(),
    };
  }

  /**
   * 加入：校验 token / 角色 / 租户启用 / 手机号全局唯一 → 事务内建账号并占用邀请
   * → 复用登录签发逻辑（与登录同形的响应）。
   */
  async join(input: JoinInput): Promise<LoginResult> {
    const { invite, role, tenant } = await this.loadInvite(input.token);

    const existing = await this.prisma.client.$queryRaw<Array<{ id: string }>>(
      Prisma.sql`
        SELECT "id"
        FROM "users"
        WHERE "phone" = ${input.phone} AND "deleted_at" IS NULL
        LIMIT 1
      `,
    );
    if (existing.length > 0) {
      throw problem(409, 'PHONE_TAKEN', '该手机号已注册，请直接登录');
    }

    const passwordHash = await hashPassword(input.password);
    let userId = '';
    try {
      userId = await runWithTenant(tenant.id, async () =>
        this.prisma.client.$transaction(async (tx) => {
          // 条件更新占位：并发下同一邀请只能成功一次
          const nextUsed = invite.usedCount + 1;
          const data: Prisma.TenantInviteUpdateManyMutationInput = {
            usedCount: { increment: 1 },
          };
          if (nextUsed >= invite.maxUses) {
            data.status = 'USED';
          }
          const claimed = await tx.tenantInvite.updateMany({
            where: {
              id: invite.id,
              tenantId: tenant.id,
              status: 'ACTIVE',
              usedCount: invite.usedCount,
            },
            data,
          });
          if (claimed.count === 0) {
            throw problem(400, 'INVITE_INVALID', INVITE_INVALID_MESSAGE);
          }

          const user = await tx.user.create({
            data: {
              tenantId: tenant.id,
              username: input.username,
              phone: input.phone,
              phoneVerifiedAt: null,
              passwordHash,
              role: legacyRoleOf(role.code),
              roleId: role.id,
              status: 'ACTIVE',
              mustChangePassword: false,
            },
            select: { id: true },
          });
          return user.id;
        }),
      );
    } catch (error) {
      const conflict = uniqueConflictOf(error);
      if (conflict === 'phone') {
        throw problem(409, 'PHONE_TAKEN', '该手机号已注册，请直接登录');
      }
      if (conflict === 'username') {
        throw problem(409, 'USERNAME_TAKEN', '该姓名已被使用');
      }
      throw error;
    }

    return this.auth.issueSessionForJoinedUser(userId, tenant.id, input.rememberMe);
  }

  /** 加入失败审计：能定位租户时返回租户 id（不记录 token 明文） */
  async findJoinAuditContext(token: string): Promise<{ tenantId: string } | null> {
    const invite = await this.prisma.client.tenantInvite.findUnique({
      where: { tokenHash: sha256(token) },
      select: { tenantId: true },
    });
    return invite ? { tenantId: invite.tenantId } : null;
  }

  // ── 内部 ───────────────────────────────────────────────────────────

  private async findInvitableRole(tenantId: string, roleId: string): Promise<InviteRole> {
    const role = await this.prisma.client.role.findFirst({
      where: { id: roleId, tenantId, isSystem: false, deletedAt: null },
      select: {
        id: true,
        code: true,
        name: true,
        isSystem: true,
        isActive: true,
        deletedAt: true,
        tenantId: true,
      },
    });
    if (!role) {
      const system = await this.prisma.client.role.findFirst({
        where: { id: roleId, isSystem: true, tenantId: null },
        select: { id: true },
      });
      throw problem(
        400,
        'ROLE_INVALID',
        system ? '邀请不能绑定系统管理员角色' : '角色不存在，请重新选择',
      );
    }
    if (!role.isActive) {
      throw problem(400, 'ROLE_INVALID', '角色已停用，请重新选择');
    }
    return role;
  }

  // 校验顺序：token 存在 → ACTIVE → 未过期 → 未用满 → 租户启用 → 角色属于本租户且启用；统一 400。
  private async loadInvite(token: string): Promise<LoadedInvite> {
    const invite = await this.prisma.client.tenantInvite.findUnique({
      where: { tokenHash: sha256(token) },
      select: {
        id: true,
        tenantId: true,
        expiresAt: true,
        maxUses: true,
        usedCount: true,
        status: true,
        role: {
          select: {
            id: true,
            code: true,
            name: true,
            isSystem: true,
            isActive: true,
            deletedAt: true,
            tenantId: true,
          },
        },
      },
    });
    if (
      !invite ||
      invite.status !== 'ACTIVE' ||
      invite.expiresAt <= new Date() ||
      invite.usedCount >= invite.maxUses
    ) {
      throw problem(400, 'INVITE_INVALID', INVITE_INVALID_MESSAGE);
    }

    const tenant = await this.prisma.client.tenant.findUnique({
      where: { id: invite.tenantId },
      select: { id: true, status: true },
    });
    if (!tenant || tenant.status !== 'ACTIVE') {
      throw problem(400, 'INVITE_INVALID', INVITE_INVALID_MESSAGE);
    }

    const role = invite.role;
    if (
      role.tenantId !== tenant.id ||
      role.isSystem ||
      role.deletedAt !== null ||
      !role.isActive
    ) {
      throw problem(400, 'INVITE_INVALID', INVITE_INVALID_MESSAGE);
    }

    return {
      invite: {
        id: invite.id,
        tenantId: invite.tenantId,
        expiresAt: invite.expiresAt,
        maxUses: invite.maxUses,
        usedCount: invite.usedCount,
        status: invite.status,
      },
      role,
      tenant,
    };
  }
}
