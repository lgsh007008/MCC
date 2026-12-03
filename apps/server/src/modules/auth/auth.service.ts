import { Injectable, Logger } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { Prisma } from '@mcc/db';
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  RoleSummary,
  Scope,
  TenantExtensionSummary,
  TenantThemeKey,
} from '@mcc/shared';
import { SYSTEM_ROLE_ID } from '@mcc/shared';
import { hash as hashPassword, verify as verifyPassword } from '@node-rs/argon2';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { problem } from '../../common/http-problem.js';
import { PrismaService } from '../../common/prisma.service.js';
import { RedisService } from '../../common/redis.service.js';
import type { AuthUser } from '../../common/decorators/current-user.decorator.js';
import { runWithTenant, TenantService, TenantBrandingService, type TenantMenuSettingsDto, type TenantSummary } from '../tenant/index.js';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  LOGIN_FAIL_LIMIT,
  LOGIN_FAIL_LOCK_SECONDS,
  loginFailKey,
  REFRESH_REMEMBER_TTL_DAYS,
  REFRESH_SESSION_TTL_DAYS,
  TENANT_TOKEN_AUDIENCE,
} from './auth.constants.js';
import { RolesService } from './roles.service.js';

export interface LoginResult {
  userId: string;
  tenantId: string;
  tenantCode: string;
  accessToken: string;
  refreshToken: string;
  rememberMe: boolean;
  username: string;
  role: RoleSummary;
  permissions: Scope[];
  mustChangePassword: boolean;
  // 有效功能（套餐 ∪ 覆盖）：前端菜单按 feature ∩ scope 裁剪（design/账号与权限.md §7）
  features: string[];
  // 当前租户启用的扩展：菜单按扩展定义追加（design/租户.md §6.5）
  extensions: TenantExtensionSummary[];
  // 租户菜单设置覆盖：与共享菜单目录合并后生成侧边栏（design/平台布局.md §1.3）
  menuSettings: TenantMenuSettingsDto;
  // 租户首页模式（R-平台布局-005 / R-租户-005）：登录与首页标签使用同一目标。
  homeMode: 'generic' | 'module';
  homeModuleKey: string | null;
  // 首页标签自定义名（R-租户-005）：空串表示自动——模块显示名 /「首页」。
  homeTabTitle: string;
  // 租户主题色板（R-租户-006）：登录 / 刷新响应与 mcc_theme Cookie 同源
  themePalette: TenantThemeKey;
}

export interface LogoutResult {
  userId: string;
  tenantId: string;
  username: string;
  roleCode: string;
}

type SessionUser = {
  id: string;
  username: string;
  roleId: string;
  permissionEpoch: number;
  mustChangePassword: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly tenants: TenantService,
    private readonly branding: TenantBrandingService,
    private readonly roles: RolesService,
  ) {}

  // 只读用户目录（design/账号与权限.md §3）：供业务模块负责人选择器与名称校验使用。
  async listUserOptions(): Promise<Array<{ id: string; name: string }>> {
    const rows = await this.prisma.client.user.findMany({
      where: { deletedAt: null, status: 'ACTIVE' },
      orderBy: { username: 'asc' },
      take: 500,
      select: { id: true, username: true },
    });
    return rows.map((row) => ({ id: row.id, name: row.username }));
  }

  // 负责人校验与姓名快照（ADR-021）：业务模块新建 / 改派负责人时调用。
  async assertActiveUser(id: string): Promise<{ id: string; name: string }> {
    const row = await this.prisma.client.user.findFirst({
      where: { id, deletedAt: null, status: 'ACTIVE' },
      select: { id: true, username: true },
    });
    if (!row) {
      throw problem(400, 'OWNER_NOT_FOUND', '负责人不存在或已停用');
    }
    return { id: row.id, name: row.username };
  }

  // 登录：手机号反查用户与租户（未知手机号 / 停用租户 / 凭证错误统一提示）
  // → 租户作用域内校验账号 → Redis 失败计数锁定（5 次 / 15 分钟）→ 签发带租户与 epoch 的双令牌。
  // hostTenantId：子域登录边界（ADR-019）传入 Host 命中的租户，跨租户按统一提示拒绝且不签发会话。
  async login(input: LoginInput, hostTenantId?: string): Promise<LoginResult> {
    const failKey = loginFailKey(input.phone);
    await this.assertNotLocked(failKey);

    const ref = await this.findUserRefByPhone(input.phone);
    const tenant = ref
      ? await this.tenants.assertActiveById(ref.tenantId).catch(() => null)
      : null;
    const user =
      tenant && ref
        ? await runWithTenant(tenant.id, async () => {
            return this.prisma.client.user.findFirst({
              where: { id: ref.id, deletedAt: null },
            });
          })
        : null;
    const passwordOk = user ? await verifyPassword(user.passwordHash, input.password) : false;

    if (
      !tenant ||
      !user ||
      !passwordOk ||
      (hostTenantId !== undefined && tenant.id !== hostTenantId)
    ) {
      await this.recordFailure(failKey);
      throw problem(401, 'INVALID_CREDENTIALS', '手机号或密码错误');
    }
    // 防枚举（R-账号与权限-001）：停用账号与凭证错误统一提示，不暴露账号状态。
    if (user.status !== 'ACTIVE') {
      await this.recordFailure(failKey);
      throw problem(401, 'INVALID_CREDENTIALS', '手机号或密码错误');
    }

    await this.redis.del(failKey);

    return this.issueSession(user, tenant, input.rememberMe);
  }

  // 自助注册（R-账号与权限-005 / design/账号与权限.md §9）：
  // 反枚举 → tenant 开通标准版租户 → 本租户作用域内建首管理员 → 复用登录签发会话。
  // 首管理员指向系统 ADMIN，不 seed 自定义角色；创建失败时把新租户置为停用。
  async register(input: RegisterInput): Promise<LoginResult> {
    this.assertRegistrationOpen();

    if (await this.findUserRefByPhone(input.phone)) {
      throw problem(409, 'PHONE_TAKEN', '该手机号已注册，请直接登录');
    }

    const passwordHash = await hashPassword(input.password);
    const tenant = await this.tenants.createSelfRegistered(input.companyName);

    let user: SessionUser;
    try {
      user = await runWithTenant(tenant.id, async () => {
        return this.prisma.client.user.create({
          data: {
            tenantId: tenant.id,
            username: input.username,
            phone: input.phone,
            phoneVerifiedAt: null,
            passwordHash,
            role: 'ADMIN',
            roleId: SYSTEM_ROLE_ID,
            status: 'ACTIVE',
            mustChangePassword: false,
          },
          select: {
            id: true,
            username: true,
            roleId: true,
            permissionEpoch: true,
            mustChangePassword: true,
          },
        });
      });
    } catch (error) {
      await this.tenants.setStatus(tenant.id, { status: 'suspended' }).catch((cause: unknown) => {
        this.logger.error(
          `自助注册失败后停用租户 ${tenant.id} 失败：${cause instanceof Error ? cause.message : String(cause)}`,
        );
      });
      // 并发下同一手机号被抢先注册：唯一约束兜底，仍按反枚举口径提示
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw problem(409, 'PHONE_TAKEN', '该手机号已注册，请直接登录');
      }
      throw error;
    }

    // 行业包安装为尽力而为：失败不阻断注册，租户已建好，可由平台运营在后台补装。
    if (input.packageKey) {
      try {
        await this.tenants.installPackage(tenant.id, { packageKey: input.packageKey });
      } catch (error) {
        this.logger.warn(
          `自助注册安装行业包失败 ${tenant.id}/${input.packageKey}：${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    return this.issueSession(user, tenant, input.rememberMe);
  }

  /** 自助注册可选行业包（公开接口，只含标识与名称；design/行业包.md） */
  async registrationPackages(): Promise<Array<{ packageKey: string; name: string }>> {
    return this.tenants.listRegistrationPackages();
  }

  // 登录与自助注册共用的会话签发：刷新令牌（前缀带租户 id）+ 有效角色 / 功能 + 访问令牌。
  private async issueSession(
    user: SessionUser,
    tenant: TenantSummary,
    rememberMe: boolean,
  ): Promise<LoginResult> {
    const effective = await this.roles.resolveEffectiveRole(tenant.id, user.roleId);
    if (!effective) {
      throw problem(401, 'ROLE_INVALID', '当前角色不存在，请联系管理员');
    }
    if (!effective.isActive) {
      throw problem(403, 'ROLE_INACTIVE', '当前角色已停用，请联系管理员');
    }

    const ttlDays = rememberMe ? REFRESH_REMEMBER_TTL_DAYS : REFRESH_SESSION_TTL_DAYS;
    const refreshToken = `${tenant.id}.${randomBytes(32).toString('base64url')}`;
    await runWithTenant(tenant.id, async () => {
      await this.prisma.client.refreshToken.create({
        data: {
          tenantId: tenant.id,
          tokenHash: sha256(refreshToken),
          userId: user.id,
          expiresAt: new Date(Date.now() + ttlDays * DAY_MS),
          tenantEpoch: tenant.sessionEpoch,
        },
      });
    });

    const features = await this.tenants.getEffectiveFeatures(tenant.id);
    const [extensions, menuSettings, themePalette] = await Promise.all([
      this.tenants.getClientExtensions(tenant.id),
      this.tenants.getMenuSettings(tenant.id),
      this.branding.getThemePalette(tenant.id),
    ]);

    return {
      userId: user.id,
      tenantId: tenant.id,
      tenantCode: tenant.code,
      accessToken: this.signAccessToken(user, tenant, effective.role),
      refreshToken,
      rememberMe,
      username: user.username,
      role: effective.role,
      permissions: effective.permissions,
      mustChangePassword: user.mustChangePassword,
      features,
      extensions,
      menuSettings,
      homeMode: tenant.homeMode,
      homeModuleKey: tenant.homeModuleKey,
      homeTabTitle: tenant.homeTabTitle,
      themePalette,
    };
  }

  // 邀请加入成功后复用登录签发（R-账号与权限-007）：返回与登录同形的会话。
  // 账号在建号事务中已创建，这里只补租户状态与账号存在性校验，再走同一签发路径。
  async issueSessionForJoinedUser(
    userId: string,
    tenantId: string,
    rememberMe: boolean,
  ): Promise<LoginResult> {
    const tenant = await this.tenants.findById(tenantId);
    if (!tenant || tenant.status !== 'active') {
      throw problem(400, 'INVITE_INVALID', '邀请链接无效或已过期，请联系管理员');
    }
    const user = await runWithTenant(tenantId, async () => {
      return this.prisma.client.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: {
          id: true,
          username: true,
          roleId: true,
          permissionEpoch: true,
          mustChangePassword: true,
        },
      });
    });
    if (!user) {
      throw problem(400, 'INVITE_INVALID', '邀请链接无效或已过期，请联系管理员');
    }
    return this.issueSession(user, tenant, rememberMe);
  }

  // 登录失败审计需要租户归属：手机号命中时返回租户与显示名，未命中返回 null。
  async findLoginAuditContext(
    phone: string,
  ): Promise<{ tenantId: string; username: string } | null> {
    const ref = await this.findUserRefByPhone(phone);
    return ref ? { tenantId: ref.tenantId, username: ref.username } : null;
  }

  // 刷新：按令牌前缀定位租户 → 校验租户启用与 epoch → 校验刷新令牌与账号状态 → 签发新访问令牌。
  async refresh(
    refreshToken: string | undefined,
  ): Promise<{
    accessToken: string;
    role: RoleSummary;
    permissions: Scope[];
    features: string[];
    extensions: TenantExtensionSummary[];
    menuSettings: TenantMenuSettingsDto;
    homeMode: 'generic' | 'module';
    homeModuleKey: string | null;
    homeTabTitle: string;
    mustChangePassword: boolean;
    themePalette: TenantThemeKey;
  }> {
    if (!refreshToken) {
      throw problem(401, 'TOKEN_MISSING', '缺少刷新令牌');
    }
    const tenantId = this.tenantIdOf(refreshToken);
    if (!tenantId) {
      throw problem(401, 'TOKEN_INVALID', '刷新令牌无效或已过期');
    }
    const tenant = await this.tenants.findById(tenantId);
    if (!tenant || tenant.status !== 'active') {
      throw problem(401, 'TOKEN_INVALID', '刷新令牌无效或已过期');
    }

    const record = await runWithTenant(tenant.id, async () => {
      return this.prisma.client.refreshToken.findFirst({
        where: { tokenHash: sha256(refreshToken) },
        include: { user: true },
      });
    });
    if (
      !record ||
      record.revokedAt !== null ||
      record.expiresAt <= new Date() ||
      record.user.deletedAt !== null ||
      record.user.status !== 'ACTIVE' ||
      // 停用租户后 epoch 递增，旧刷新令牌一律拒绝（design/租户.md §6.2）
      record.tenantEpoch !== tenant.sessionEpoch
    ) {
      throw problem(401, 'TOKEN_INVALID', '刷新令牌无效或已过期');
    }

    const effective = await this.roles.resolveEffectiveRole(tenant.id, record.user.roleId);
    if (!effective) {
      throw problem(401, 'TOKEN_INVALID', '刷新令牌无效或已过期');
    }
    if (!effective.isActive) {
      throw problem(403, 'ROLE_INACTIVE', '当前角色已停用，请联系管理员');
    }

    const [features, extensions, menuSettings, themePalette] = await Promise.all([
      this.tenants.getEffectiveFeatures(tenant.id),
      this.tenants.getClientExtensions(tenant.id),
      this.tenants.getMenuSettings(tenant.id),
      this.branding.getThemePalette(tenant.id),
    ]);
    return {
      accessToken: this.signAccessToken(record.user, tenant, effective.role),
      role: effective.role,
      permissions: effective.permissions,
      features,
      extensions,
      menuSettings,
      homeMode: tenant.homeMode,
      homeModuleKey: tenant.homeModuleKey,
      homeTabTitle: tenant.homeTabTitle,
      mustChangePassword: record.user.mustChangePassword,
      themePalette,
    };
  }

  // 登出：撤销当前刷新令牌（记录保留，供审计）；返回操作者与租户供 controller 记录审计。
  async logout(refreshToken: string | undefined): Promise<LogoutResult | null> {
    if (!refreshToken) {
      return null;
    }
    const tenantId = this.tenantIdOf(refreshToken);
    if (!tenantId) {
      return null;
    }
    const record = await runWithTenant(tenantId, async () => {
      return this.prisma.client.refreshToken.findFirst({
        where: { tokenHash: sha256(refreshToken) },
        include: { user: { include: { roleRecord: { select: { code: true } } } } },
      });
    });
    await runWithTenant(tenantId, async () => {
      await this.prisma.client.refreshToken.updateMany({
        where: { tokenHash: sha256(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
    if (!record || record.user.deletedAt !== null) {
      return null;
    }
    return {
      userId: record.user.id,
      tenantId,
      username: record.user.username,
      roleCode: record.user.roleRecord.code,
    };
  }

  // 修改密码：校验旧密码 → 更新哈希 → 撤销该账号全部刷新会话（其他端需重新登录）。
  async changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
    const user = await this.prisma.client.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt !== null) {
      throw problem(401, 'UNAUTHORIZED', '登录态无效');
    }
    const passwordOk = await verifyPassword(user.passwordHash, input.oldPassword);
    if (!passwordOk) {
      throw problem(401, 'INVALID_CREDENTIALS', '旧密码不正确');
    }
    // 单数 update 无法附加租户条件（where 为唯一键），统一走 updateMany（数据层自动注入租户条件）
    await this.prisma.client.user.updateMany({
      where: { id: userId },
      data: {
        passwordHash: await hashPassword(input.newPassword),
        mustChangePassword: false,
      },
    });
    await this.prisma.client.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // 访问令牌校验（鉴权守卫经此消费，design/账号与权限.md §6）：
  // 受众必须为 web；载荷必须携带租户、角色与 epoch，否则视为无效。
  verifyAccessToken(token: string | undefined): AuthUser {
    if (!token) {
      throw problem(401, 'UNAUTHORIZED', '未登录');
    }
    try {
      const payload = jwt.verify(token, this.jwtSecret(), {
        audience: TENANT_TOKEN_AUDIENCE,
      }) as JwtPayload & {
        username?: string;
        roleId?: string;
        roleCode?: string;
        tenantId?: string;
        tenantEpoch?: number;
        permissionEpoch?: number;
        mustChangePassword?: boolean;
      };
      if (
        !payload.sub ||
        typeof payload.username !== 'string' ||
        typeof payload.roleId !== 'string' ||
        typeof payload.roleCode !== 'string' ||
        typeof payload.tenantId !== 'string' ||
        typeof payload.tenantEpoch !== 'number' ||
        typeof payload.permissionEpoch !== 'number'
      ) {
        throw problem(401, 'TOKEN_INVALID', '访问令牌无效');
      }
      return {
        userId: payload.sub,
        username: payload.username,
        roleId: payload.roleId,
        roleCode: payload.roleCode,
        tenantId: payload.tenantId,
        tenantEpoch: payload.tenantEpoch,
        permissionEpoch: payload.permissionEpoch,
        mustChangePassword: payload.mustChangePassword === true,
      };
    } catch {
      throw problem(401, 'TOKEN_INVALID', '访问令牌无效或已过期');
    }
  }

  // 每次请求校验账号当前状态：改角色递增 permissionEpoch 后，旧访问令牌立即失效；
  // 停用 / 软删同样即时拒绝（design/账号与权限.md §4）。
  async assertAccessCurrent(user: AuthUser): Promise<void> {
    const current = await runWithTenant(user.tenantId, async () =>
      this.prisma.client.user.findFirst({
        where: { id: user.userId, deletedAt: null },
        select: { status: true, roleId: true, permissionEpoch: true },
      }),
    );
    if (
      !current ||
      current.status !== 'ACTIVE' ||
      current.roleId !== user.roleId ||
      current.permissionEpoch !== user.permissionEpoch
    ) {
      throw problem(401, 'TOKEN_INVALID', '登录状态已失效，请重新登录');
    }
  }

  private signAccessToken(
    user: SessionUser,
    tenant: TenantSummary,
    role: RoleSummary,
  ): string {
    return jwt.sign(
      {
        username: user.username,
        roleId: role.id,
        roleCode: role.code,
        tenantId: tenant.id,
        tenantEpoch: tenant.sessionEpoch,
        permissionEpoch: user.permissionEpoch,
        mustChangePassword: user.mustChangePassword,
      },
      this.jwtSecret(),
      {
        subject: user.id,
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
        audience: TENANT_TOKEN_AUDIENCE,
      },
    );
  }

  // 登录前按全局唯一手机号定位用户与租户。User 是租户表，读取受租户扩展约束，
  // 此处必须先做一次不带租户条件的窄查询（只取 id / tenant_id / username），
  // 之后所有读写仍在 runWithTenant 内完成（ADR-015）。
  private async findUserRefByPhone(
    phone: string,
  ): Promise<{ id: string; tenantId: string; username: string } | null> {
    const rows = await this.prisma.client.$queryRaw<
      Array<{ id: string; tenantId: string; username: string }>
    >(
      Prisma.sql`
        SELECT "id", "tenant_id" AS "tenantId", "username"
        FROM "users"
        WHERE "phone" = ${phone} AND "deleted_at" IS NULL
        LIMIT 1
      `,
    );
    return rows[0] ?? null;
  }

  // 刷新令牌格式 `${tenantId}.${random}`；租户 id 为 uuid 或首个租户的历史值 default
  private tenantIdOf(token: string): string | null {
    const index = token.indexOf('.');
    return index > 0 ? token.slice(0, index) : null;
  }

  // 开放开关：未设置或非 false 即开放（本地 / 测试默认开启，生产由部署环境显式控制）
  private assertRegistrationOpen(): void {
    if (process.env.REGISTRATION_OPEN === 'false') {
      throw problem(403, 'REGISTRATION_CLOSED', '当前未开放自助注册，请联系平台运营开通');
    }
  }

  private async assertNotLocked(failKey: string): Promise<void> {
    const failed = await this.redis.get(failKey);
    if (failed !== null && Number(failed) >= LOGIN_FAIL_LIMIT) {
      const ttl = await this.redis.ttl(failKey);
      throw problem(429, 'AUTH_LOCKED', '连续失败次数过多，账号已锁定 15 分钟，请稍后再试', {
        retryAfterSeconds: ttl > 0 ? ttl : LOGIN_FAIL_LOCK_SECONDS,
      });
    }
  }

  private async recordFailure(failKey: string): Promise<void> {
    const count = await this.redis.incr(failKey);
    if (count === 1) {
      await this.redis.expire(failKey, LOGIN_FAIL_LOCK_SECONDS);
    }
  }

  private jwtSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('缺少 JWT_SECRET 环境变量（见 apps/server/.env.example）');
    }
    return secret;
  }
}
