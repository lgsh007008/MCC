import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@mcc/db';
import { SYSTEM_ROLE_ID } from '@mcc/shared';
import { hash } from '@node-rs/argon2';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { API_PREFIX } from '../src/common/api-prefix.js';
import { PrismaService } from '../src/common/prisma.service.js';
import { RedisService } from '../src/common/redis.service.js';
import { scopedClient, testPhone } from './helpers.js';

// 员工邀请加入（R-账号与权限-007 / design/账号与权限.md §10）：
// 邀请创建 / 列表 / 撤销 / 过期、手机号冲突、加入成功与子域登录边界。
// 使用独立租户，避免与其它 spec 的子域与账号互相干扰。

const BASE_DOMAIN = 'join.test';
const PASSWORD = 'Secret#12345';

describe('员工邀请加入（契约/集成）', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let tenantId = '';
  let otherTenantId = '';
  let adminToken = '';
  let roleId = '';
  let secondInviteId = '';
  const stamp = Date.now();
  const tenantCode = `TN-7${String(stamp % 10000).padStart(4, '0')}`;
  const otherTenantCode = `TN-6${String((stamp + 2) % 10000).padStart(4, '0')}`;
  const subdomain = `join${String(stamp).slice(-6)}`;
  const otherSubdomain = `other${String(stamp).slice(-6)}`;
  const adminName = `it-invite-admin-${stamp}`;
  const adminPhone = testPhone(adminName);
  const joinPhone = testPhone(`it-invite-join-${stamp}`);

  const http = () => request(app.getHttpServer());
  const auth = (req: request.Test) => req.set('Authorization', `Bearer ${adminToken}`);
  const db = () => scopedClient(prisma.client, tenantId);

  const createInvite = async (body: Record<string, unknown> = {}) => {
    const res = await auth(http().post(`/${API_PREFIX}/users/invites`)).send({
      roleId,
      ...body,
    });
    return res;
  };

  const tokenOf = (url: string): string => {
    const parsed = new URL(url);
    return parsed.searchParams.get('token') ?? '';
  };

  const waitForLog = async (
    where: Prisma.EventLogWhereInput,
  ): Promise<Prisma.EventLogGetPayload<object>> => {
    const start = Date.now();
    while (Date.now() - start < 3_000) {
      const row = await db().eventLog.findFirst({
        where,
        orderBy: { createdAt: 'desc' },
      });
      if (row) {
        return row;
      }
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    throw new Error(`未等到审计记录：${JSON.stringify(where)}`);
  };

  beforeAll(async () => {
    process.env.TENANT_BASE_DOMAIN = BASE_DOMAIN;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix(API_PREFIX);
    app.use(cookieParser());
    await app.init();
    prisma = app.get(PrismaService);
    redis = app.get(RedisService);

    const plan = await prisma.client.plan.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    const tenant = await prisma.client.tenant.create({
      data: {
        code: tenantCode,
        name: `it-invite-${stamp}`,
        planId: plan.id,
        status: 'ACTIVE',
        subdomain,
      },
    });
    tenantId = tenant.id;
    const other = await prisma.client.tenant.create({
      data: {
        code: otherTenantCode,
        name: `it-invite-other-${stamp}`,
        planId: plan.id,
        status: 'ACTIVE',
        subdomain: otherSubdomain,
      },
    });
    otherTenantId = other.id;

    const role = await prisma.client.role.create({
      data: {
        tenantId,
        code: 'IT_SALES',
        name: 'IT 销售',
        description: '邀请测试角色',
        isSystem: false,
        isMigration: false,
        isActive: true,
        version: 1,
      },
      select: { id: true },
    });
    roleId = role.id;

    await scopedClient(prisma.client, tenantId).user.create({
      data: {
        tenantId,
        username: adminName,
        phone: adminPhone,
        passwordHash: await hash(PASSWORD),
        role: 'ADMIN',
        roleId: SYSTEM_ROLE_ID,
        status: 'ACTIVE',
        mustChangePassword: false,
      },
    });
    const login = await http().post(`/${API_PREFIX}/auth/login`).send({
      phone: adminPhone,
      password: PASSWORD,
      rememberMe: false,
    });
    expect(login.status).toBe(200);
    adminToken = login.body.accessToken as string;
  });

  beforeEach(async () => {
    const keys = await redis.keys('rate:*');
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  });

  afterAll(async () => {
    const scoped = scopedClient(prisma.client, tenantId);
    await scoped.refreshToken.deleteMany({}).catch(() => undefined);
    await scoped.eventLog.deleteMany({}).catch(() => undefined);
    await scoped.user.deleteMany({}).catch(() => undefined);
    await prisma.client.tenantInvite.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.client.rolePermission.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.client.role.deleteMany({ where: { tenantId } }).catch(() => undefined);
    const otherScoped = scopedClient(prisma.client, otherTenantId);
    await otherScoped.refreshToken.deleteMany({}).catch(() => undefined);
    await otherScoped.eventLog.deleteMany({}).catch(() => undefined);
    await otherScoped.user.deleteMany({}).catch(() => undefined);
    await prisma.client.tenant.deleteMany({
      where: { id: { in: [tenantId, otherTenantId] } },
    });
    await app.close();
  });

  it('创建邀请返回一次性链接，数据库只存令牌哈希', async () => {
    const res = await createInvite();
    expect(res.status).toBe(201);
    // 已配置子域时链接指向品牌化子域，端口 / 协议随 TENANT_PUBLIC_BASE_URL
    expect(res.body.url).toMatch(new RegExp(`^https?://${subdomain}\\.`));
    expect(res.body.url).toContain('/join?token=');
    expect(new Date(res.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect(res.body.role).toMatchObject({ id: roleId, code: 'IT_SALES', name: 'IT 销售' });

    const token = tokenOf(res.body.url as string);
    expect(token.length).toBeGreaterThan(30);

    const row = await prisma.client.tenantInvite.findUnique({
      where: { id: res.body.id as string },
    });
    expect(row).not.toBeNull();
    expect(row!.tokenHash).not.toBe(token);
    expect(row!.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(row!.status).toBe('ACTIVE');
    expect(row!.usedCount).toBe(0);
    expect(row!.maxUses).toBe(1);
    expect(row!.tenantId).toBe(tenantId);
  });

  it('邀请列表不返回令牌明文，状态与已用 / 上限可见', async () => {
    const res = await auth(http().get(`/${API_PREFIX}/users/invites`));
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    const item = res.body.items[0] as Record<string, unknown>;
    expect(item).toMatchObject({
      role: expect.objectContaining({ code: 'IT_SALES' }),
      createdByName: adminName,
      status: 'active',
      usedCount: 0,
      maxUses: 1,
    });
    expect(item).not.toHaveProperty('token');
    expect(item).not.toHaveProperty('url');
    expect(item).not.toHaveProperty('tokenHash');
  });

  it('join-context 返回租户品牌公开字段、角色名与有效期', async () => {
    const created = await createInvite();
    const token = tokenOf(created.body.url as string);
    const res = await http()
      .get(`/${API_PREFIX}/auth/join-context`)
      .query({ token });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      subdomain,
      displayName: `it-invite-${stamp}`,
      loginTitle: '登录',
      roleName: 'IT 销售',
    });
    expect(new Date(res.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it('加入成功：创建账号、邀请置 USED、返回与登录同形响应并种刷新 Cookie', async () => {
    const created = await createInvite();
    const token = tokenOf(created.body.url as string);

    const res = await http()
      .post(`/${API_PREFIX}/auth/join`)
      .send({ token, username: '新员工', phone: joinPhone, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTypeOf('string');
    expect(res.body.role).toMatchObject({ code: 'IT_SALES', name: 'IT 销售' });
    expect(res.body.mustChangePassword).toBe(false);
    expect(res.body.extensions).toEqual([]);
    expect(String(res.headers['set-cookie'] ?? '')).toContain('mcc_refresh=');

    const user = await db().user.findFirst({ where: { phone: joinPhone } });
    expect(user).not.toBeNull();
    expect(user!.username).toBe('新员工');
    expect(user!.roleId).toBe(roleId);
    expect(user!.status).toBe('ACTIVE');
    expect(user!.mustChangePassword).toBe(false);
    expect(user!.phoneVerifiedAt).toBeNull();

    const invite = await prisma.client.tenantInvite.findUnique({
      where: { id: created.body.id as string },
    });
    expect(invite!.status).toBe('USED');
    expect(invite!.usedCount).toBe(1);

    // 已用邀请不能再次使用
    const reuse = await http()
      .post(`/${API_PREFIX}/auth/join`)
      .send({ token, username: '另一员工', phone: testPhone(`reuse-${stamp}`), password: PASSWORD });
    expect(reuse.status).toBe(400);
    expect(reuse.body.code).toBe('INVITE_INVALID');

    // 加入后的账号可在主站正常登录
    const login = await http().post(`/${API_PREFIX}/auth/login`).send({
      phone: joinPhone,
      password: PASSWORD,
      rememberMe: false,
    });
    expect(login.status).toBe(200);
    expect(login.body.role.code).toBe('IT_SALES');
  });

  it('邀请不能绑定系统管理员角色', async () => {
    const res = await createInvite({ roleId: SYSTEM_ROLE_ID });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('ROLE_INVALID');
  });

  it('手机号已存在返回 409 PHONE_TAKEN，邀请保持可用', async () => {
    const created = await createInvite();
    secondInviteId = created.body.id as string;
    const token = tokenOf(created.body.url as string);

    const res = await http()
      .post(`/${API_PREFIX}/auth/join`)
      .send({ token, username: '重复手机号', phone: adminPhone, password: PASSWORD });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PHONE_TAKEN');
    expect(res.body.message).toBe('该手机号已注册，请直接登录');

    const invite = await prisma.client.tenantInvite.findUnique({ where: { id: secondInviteId } });
    expect(invite!.status).toBe('ACTIVE');
    expect(invite!.usedCount).toBe(0);
  });

  it('撤销邀请后链接立即失效', async () => {
    const revokeTarget = await createInvite();
    const revokeToken = tokenOf(revokeTarget.body.url as string);

    const revoked = await auth(
      http().delete(`/${API_PREFIX}/users/invites/${revokeTarget.body.id}`),
    );
    expect(revoked.status).toBe(204);

    const context = await http()
      .get(`/${API_PREFIX}/auth/join-context`)
      .query({ token: revokeToken });
    expect(context.status).toBe(400);
    expect(context.body.code).toBe('INVITE_INVALID');

    // 撤销也作用于手机号冲突用例留下的邀请
    const second = await auth(http().delete(`/${API_PREFIX}/users/invites/${secondInviteId}`));
    expect(second.status).toBe(204);
  });

  it('过期邀请统一 400 INVITE_INVALID', async () => {
    const created = await createInvite();
    const token = tokenOf(created.body.url as string);
    await prisma.client.tenantInvite.update({
      where: { id: created.body.id as string },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const context = await http()
      .get(`/${API_PREFIX}/auth/join-context`)
      .query({ token });
    expect(context.status).toBe(400);
    expect(context.body.code).toBe('INVITE_INVALID');

    const join = await http()
      .post(`/${API_PREFIX}/auth/join`)
      .send({ token, username: '过期员工', phone: testPhone(`expired-${stamp}`), password: PASSWORD });
    expect(join.status).toBe(400);
    expect(join.body.code).toBe('INVITE_INVALID');
  });

  it('未配置子域时回退为当前访问站点的路径式链接，邀请仍可用', async () => {
    await prisma.client.tenant.update({ where: { id: tenantId }, data: { subdomain: null } });
    try {
      const res = await createInvite();
      expect(res.status).toBe(201);
      expect(res.body.url).toMatch(/\/join\?token=/);
      expect(res.body.url).not.toContain(`${BASE_DOMAIN}/join`);

      const token = tokenOf(res.body.url as string);
      const context = await http()
        .get(`/${API_PREFIX}/auth/join-context`)
        .query({ token });
      expect(context.status).toBe(200);
      expect(context.body.displayName).toBe(`it-invite-${stamp}`);
    } finally {
      await prisma.client.tenant.update({ where: { id: tenantId }, data: { subdomain } });
    }
  });

  it('子域登录只允许该租户手机号，跨租户与未知子域统一提示', async () => {
    const valid = await http()
      .post(`/${API_PREFIX}/auth/login`)
      .set('Host', `${subdomain}.${BASE_DOMAIN}`)
      .send({ phone: joinPhone, password: PASSWORD, rememberMe: false });
    expect(valid.status).toBe(200);

    const crossTenant = await http()
      .post(`/${API_PREFIX}/auth/login`)
      .set('Host', `${otherSubdomain}.${BASE_DOMAIN}`)
      .send({ phone: joinPhone, password: PASSWORD, rememberMe: false });
    expect(crossTenant.status).toBe(401);
    expect(crossTenant.body.code).toBe('INVALID_CREDENTIALS');
    expect(crossTenant.body.message).toBe('手机号或密码错误');

    const unknownHost = await http()
      .post(`/${API_PREFIX}/auth/login`)
      .set('Host', `unknown.${BASE_DOMAIN}`)
      .send({ phone: joinPhone, password: PASSWORD, rememberMe: false });
    expect(unknownHost.status).toBe(401);
    expect(unknownHost.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('创建 / 撤销 / 加入写租户审计，且不记录密码与令牌明文', async () => {
    const createLog = await waitForLog({ action: 'invite_create' });
    expect(createLog.tenantId).toBe(tenantId);
    const revokeLog = await waitForLog({ action: 'invite_revoke' });
    expect(revokeLog.tenantId).toBe(tenantId);
    const joinLog = await waitForLog({ action: 'join', result: 'ok' });
    expect(joinLog.tenantId).toBe(tenantId);
    expect(joinLog.result).toBe('ok');
    expect(JSON.stringify(joinLog)).not.toContain(PASSWORD);
  });
});
