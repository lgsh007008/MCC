import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from '@node-rs/argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SCOPES, SYSTEM_ROLE_ID } from '@mcc/shared';
import { AppModule } from '../src/app.module.js';
import { API_PREFIX } from '../src/common/api-prefix.js';
import { PrismaService } from '../src/common/prisma.service.js';
import { RedisService } from '../src/common/redis.service.js';
import { TenantService } from '../src/modules/tenant/index.js';
import { scopedClient, TEST_TENANT_ID, testRoleId } from './helpers.js';

// 租户自定义角色（product/账号与权限.md R-账号与权限-006 / ADR-016）：
// 系统 ADMIN 只读可复制；自定义角色 CRUD；code 不可改；账号分配与旧令牌失效；
// 权限编辑下一次请求生效；已分配不可删；租户隔离；最后管理员保护；审计落库。

describe('租户自定义角色（契约/集成）', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let db: PrismaService['client'];
  let tenantService: TenantService;
  let adminToken: string;
  let workerToken: string;
  let adminId: string;
  let workerId: string;
  let workerRoleId: string;
  const stamp = Date.now();
  const password = 'Secret#12345';
  const adminName = `it-role-admin-${stamp}`;
  const workerName = `it-role-worker-${stamp}`;
  const raceAName = `it-role-race-a-${stamp}`;
  const raceBName = `it-role-race-b-${stamp}`;
  const adminPhone = `133${String(stamp).slice(-8)}`;
  const workerPhone = `132${String(stamp).slice(-8)}`;
  const raceAPhone = `131${String(stamp).slice(-8)}`;
  const raceBPhone = `130${String(stamp).slice(-8)}`;
  const otherTenantRoleId = `00000000-0000-4000-8000-${String(stamp).slice(-12)}`;

  const http = () => request(app.getHttpServer());
  const auth = (req: request.Test, token: string): request.Test =>
    req.set('Authorization', `Bearer ${token}`);

  const login = (phone: string) =>
    http().post(`/${API_PREFIX}/auth/login`).send({ phone, password, rememberMe: false });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix(API_PREFIX);
    await app.init();
    prisma = app.get(PrismaService);
    db = scopedClient(prisma.client);
    tenantService = app.get(TenantService);
    const redis = app.get(RedisService);
    const rateKeys = await redis.keys('rate:*');
    if (rateKeys.length > 0) {
      await redis.del(...rateKeys);
    }

    const admin = await db.user.create({
      data: {
        tenantId: TEST_TENANT_ID,
        username: adminName,
        phone: adminPhone,
        passwordHash: await hash(password),
        role: 'ADMIN',
        roleId: await testRoleId(db, 'ADMIN'),
      },
    });
    adminId = admin.id;
    workerRoleId = await testRoleId(db, 'WORKER');
    const worker = await db.user.create({
      data: {
        tenantId: TEST_TENANT_ID,
        username: workerName,
        phone: workerPhone,
        passwordHash: await hash(password),
        role: 'WORKER',
        roleId: workerRoleId,
      },
    });
    workerId = worker.id;

    adminToken = (await login(adminPhone)).body.accessToken as string;
    workerToken = (await login(workerPhone)).body.accessToken as string;
  });

  afterAll(async () => {
    await db.user.deleteMany({
      where: { username: { in: [adminName, workerName, raceAName, raceBName] } },
    });
    await db.role.deleteMany({ where: { tenantId: TEST_TENANT_ID, code: { startsWith: 'IT_' } } });
    await prisma.client.role.deleteMany({ where: { id: otherTenantRoleId } });
    await db.eventLog.deleteMany({ where: { actorUsername: adminName } });
    await app.close();
  });

  it('角色列表含系统 ADMIN；系统角色不可编辑 / 删除，可复制', async () => {
    const list = await auth(http().get(`/${API_PREFIX}/roles`), adminToken);
    expect(list.status).toBe(200);
    const system = list.body.items.find(
      (role: { id: string }) => role.id === SYSTEM_ROLE_ID,
    );
    expect(system.isSystem).toBe(true);
    expect(system.scopes).toEqual([...SCOPES]);
    expect(system.assignedUserCount).toBeGreaterThanOrEqual(1);

    const update = await auth(
      http().put(`/${API_PREFIX}/roles/${SYSTEM_ROLE_ID}`),
      adminToken,
    ).send({ name: '改名', description: '', scopes: ['order:view'] });
    expect(update.status).toBe(403);
    expect(update.body.code).toBe('SYSTEM_ROLE_READONLY');

    const remove = await auth(
      http().delete(`/${API_PREFIX}/roles/${SYSTEM_ROLE_ID}`),
      adminToken,
    );
    expect(remove.status).toBe(403);

    const clone = await auth(
      http().post(`/${API_PREFIX}/roles/${SYSTEM_ROLE_ID}/clone`),
      adminToken,
    ).send({ name: `IT 管理员副本 ${stamp}`, code: `IT_ADMIN_COPY_${stamp}` });
    expect(clone.status, JSON.stringify(clone.body)).toBe(201);
    expect(clone.body.isSystem).toBe(false);
    expect(clone.body.isMigration).toBe(false);
    // 复制 ADMIN 保留全部权限，但 account:manage 只归系统角色
    expect(clone.body.scopes).toEqual(SCOPES.filter((scope) => scope !== 'account:manage'));
  });

  it('权限目录按租户启用扩展标记可用性；停用模块不阻止保存存量权限', async () => {
    const initial = await auth(http().get(`/${API_PREFIX}/permissions`), adminToken);
    expect(initial.status).toBe(200);
    const initialGroups = initial.body.groups as Array<{ domain: string; available: boolean }>;
    expect(initialGroups.find((group) => group.domain === 'finance')?.available).toBe(true);
    expect(initialGroups.find((group) => group.domain === 'account')?.available).toBe(true);
    expect(initialGroups.find((group) => group.domain === 'audit')?.available).toBe(true);

    const extensions = await tenantService.listExtensions(TEST_TENANT_ID);
    const finance = extensions.find((item) => item.moduleKey === 'finance');
    expect(finance).toBeDefined();
    await tenantService.setExtensionStatus(TEST_TENANT_ID, finance!.id, { status: 'disabled' });
    try {
      const res = await auth(http().get(`/${API_PREFIX}/permissions`), adminToken);
      expect(res.status).toBe(200);
      const groups = res.body.groups as Array<{ domain: string; available: boolean }>;
      expect(groups.find((group) => group.domain === 'finance')?.available).toBe(false);
      expect(groups.find((group) => group.domain === 'order')?.available).toBe(true);
      expect(groups.find((group) => group.domain === 'account')?.available).toBe(true);
      expect(groups.find((group) => group.domain === 'audit')?.available).toBe(true);

      // 服务端仍只校验 scope 合法性，不因模块停用拒绝保存
      const created = await auth(http().post(`/${API_PREFIX}/roles`), adminToken).send({
        name: `IT 财务角色 ${stamp}`,
        code: `IT_FINANCE_${stamp}`,
        description: '',
        scopes: ['finance:view'],
        isActive: true,
      });
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      expect(created.body.scopes).toEqual(['finance:view']);
      const removed = await auth(
        http().delete(`/${API_PREFIX}/roles/${created.body.id}`),
        adminToken,
      );
      expect(removed.status).toBe(204);
    } finally {
      await tenantService.setExtensionStatus(TEST_TENANT_ID, finance!.id, { status: 'active' });
    }
  });

  it('新建自定义角色：code / 名称租户内唯一，禁止 account:manage 与保留 code', async () => {
    const created = await auth(http().post(`/${API_PREFIX}/roles`), adminToken).send({
      name: `IT 调度员 ${stamp}`,
      code: `IT_DISPATCH_${stamp}`,
      description: '集成测试角色',
      scopes: ['order:view', 'customer:view'],
      isActive: true,
    });
    expect(created.status).toBe(201);
    expect(created.body.scopes).toEqual(['order:view', 'customer:view']);

    const duplicateCode = await auth(http().post(`/${API_PREFIX}/roles`), adminToken).send({
      name: `IT 另一角色 ${stamp}`,
      code: `IT_DISPATCH_${stamp}`,
      scopes: ['order:view'],
    });
    expect(duplicateCode.status).toBe(409);
    expect(duplicateCode.body.code).toBe('ROLE_CODE_TAKEN');

    const duplicateName = await auth(http().post(`/${API_PREFIX}/roles`), adminToken).send({
      name: `IT 调度员 ${stamp}`,
      code: `IT_OTHER_${stamp}`,
      scopes: ['order:view'],
    });
    expect(duplicateName.status).toBe(409);
    expect(duplicateName.body.code).toBe('ROLE_NAME_TAKEN');

    const forbidden = await auth(http().post(`/${API_PREFIX}/roles`), adminToken).send({
      name: `IT 越权角色 ${stamp}`,
      code: `IT_ADMIN_SCOPE_${stamp}`,
      scopes: ['account:manage'],
    });
    expect(forbidden.status).toBe(400);

    const reserved = await auth(http().post(`/${API_PREFIX}/roles`), adminToken).send({
      name: `IT 保留角色 ${stamp}`,
      code: 'ADMIN',
      scopes: ['order:view'],
    });
    expect(reserved.status).toBe(400);
  });

  it('数据范围：按动作保存、CUSTOM 指定人员、共享资源强制全部，复制一并复制', async () => {
    const list = await auth(http().get(`/${API_PREFIX}/roles`), adminToken);
    const system = list.body.items.find(
      (role: { id: string }) => role.id === SYSTEM_ROLE_ID,
    );
    expect(system.dataScopes.length).toBeGreaterThan(0);
    expect(
      system.dataScopes.every((row: { scopeType: string }) => row.scopeType === 'ALL'),
    ).toBe(true);

    const created = await auth(http().post(`/${API_PREFIX}/roles`), adminToken).send({
      name: `IT 数据范围 ${stamp}`,
      code: `IT_DATA_SCOPE_${stamp}`,
      scopes: [
        'group_standard:project:view',
        'group_standard:project:manage',
        'group_standard:association:view',
      ],
      dataScopes: [
        { scope: 'group_standard:project:view', scopeType: 'CUSTOM', userIds: [workerId] },
        { scope: 'group_standard:project:manage', scopeType: 'ALL' },
        { scope: 'group_standard:association:view', scopeType: 'CUSTOM', userIds: [workerId] },
      ],
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    type DataScopeRow = {
      scope: string;
      scopeType: string;
      userIds: string[];
      users: Array<{ name: string }>;
    };
    const rowsByScope = (list: DataScopeRow[]): Map<string, DataScopeRow> =>
      new Map(list.map((row) => [row.scope, row] as const));
    const rows = rowsByScope(created.body.dataScopes as DataScopeRow[]);
    expect(rows.get('group_standard:project:view')!.scopeType).toBe('CUSTOM');
    expect(rows.get('group_standard:project:view')!.userIds).toEqual([workerId]);
    expect(rows.get('group_standard:project:view')!.users[0]!.name).toBe(workerName);
    expect(rows.get('group_standard:project:manage')!.scopeType).toBe('ALL');
    // 共享资源只允许全部，指定人员被归一化丢弃
    expect(rows.get('group_standard:association:view')!.scopeType).toBe('ALL');
    expect(rows.get('group_standard:association:view')!.userIds).toEqual([]);

    const emptyCustom = await auth(http().post(`/${API_PREFIX}/roles`), adminToken).send({
      name: `IT 空人员 ${stamp}`,
      code: `IT_DATA_EMPTY_${stamp}`,
      scopes: ['group_standard:project:view'],
      dataScopes: [{ scope: 'group_standard:project:view', scopeType: 'CUSTOM', userIds: [] }],
    });
    expect(emptyCustom.status).toBe(400);

    const unGranted = await auth(http().post(`/${API_PREFIX}/roles`), adminToken).send({
      name: `IT 未勾选 ${stamp}`,
      code: `IT_DATA_UNGRANTED_${stamp}`,
      scopes: ['group_standard:project:view'],
      dataScopes: [{ scope: 'group_standard:project:manage', scopeType: 'ALL' }],
    });
    expect(unGranted.status).toBe(400);
    expect(unGranted.body.code).toBe('DATA_SCOPE_SCOPE_INVALID');

    const updated = await auth(
      http().put(`/${API_PREFIX}/roles/${created.body.id}`),
      adminToken,
    ).send({
      name: created.body.name,
      description: created.body.description,
      scopes: ['group_standard:project:view', 'group_standard:project:manage'],
      dataScopes: [{ scope: 'group_standard:project:view', scopeType: 'SELF' }],
    });
    expect(updated.status).toBe(200);
    const updatedRows = rowsByScope(updated.body.dataScopes as DataScopeRow[]);
    expect(updatedRows.get('group_standard:project:view')!.scopeType).toBe('SELF');
    // 未提交的动作按默认值落库：维护默认 SELF
    expect(updatedRows.get('group_standard:project:manage')!.scopeType).toBe('SELF');

    const clone = await auth(
      http().post(`/${API_PREFIX}/roles/${created.body.id}/clone`),
      adminToken,
    ).send({
      name: `IT 数据范围副本 ${stamp}`,
      code: `IT_DATA_SCOPE_COPY_${stamp}`,
    });
    expect(clone.status, JSON.stringify(clone.body)).toBe(201);
    const cloneRows = rowsByScope(clone.body.dataScopes as DataScopeRow[]);
    expect(cloneRows.get('group_standard:project:view')!.scopeType).toBe('SELF');

    await auth(http().delete(`/${API_PREFIX}/roles/${clone.body.id}`), adminToken);
    const removed = await auth(
      http().delete(`/${API_PREFIX}/roles/${created.body.id}`),
      adminToken,
    );
    expect(removed.status).toBe(204);
  });

  it('租户隔离：看不到 / 改不了 / 分配不了其他租户角色', async () => {
    await prisma.client.role.create({
      data: {
        id: otherTenantRoleId,
        tenantId: 'it-tenant-other',
        code: `IT_FOREIGN_${stamp}`,
        name: `IT 外部角色 ${stamp}`,
      },
    });

    const list = await auth(http().get(`/${API_PREFIX}/roles`), adminToken);
    expect(
      list.body.items.some((role: { id: string }) => role.id === otherTenantRoleId),
    ).toBe(false);

    const update = await auth(
      http().put(`/${API_PREFIX}/roles/${otherTenantRoleId}`),
      adminToken,
    ).send({ name: '越权改名', description: '', scopes: ['order:view'] });
    expect(update.status).toBe(404);

    const assign = await auth(
      http().patch(`/${API_PREFIX}/users/${workerId}/role`),
      adminToken,
    ).send({ roleId: otherTenantRoleId });
    expect(assign.status).toBe(400);
    expect(assign.body.code).toBe('ROLE_INVALID');
  });

  it('账号分配自定义角色：旧访问令牌立即失效，按新权限授权', async () => {
    const roles = await auth(http().get(`/${API_PREFIX}/roles`), adminToken);
    const custom = roles.body.items.find(
      (role: { code: string }) => role.code === `IT_DISPATCH_${stamp}`,
    );
    expect(custom).toBeDefined();

    const changed = await auth(
      http().patch(`/${API_PREFIX}/users/${workerId}/role`),
      adminToken,
    ).send({ roleId: custom.id });
    expect(changed.status).toBe(200);
    expect(changed.body.role.code).toBe(`IT_DISPATCH_${stamp}`);

    // permissionEpoch 递增：旧访问令牌立即被拒绝
    const stale = await auth(http().get(`/${API_PREFIX}/customers`), workerToken);
    expect(stale.status).toBe(401);
    expect(stale.body.code).toBe('TOKEN_INVALID');

    const relogin = await login(workerPhone);
    expect(relogin.status).toBe(200);
    expect(relogin.body.role.code).toBe(`IT_DISPATCH_${stamp}`);
    expect(relogin.body.permissions).toEqual(['order:view', 'customer:view']);
    workerToken = relogin.body.accessToken as string;

    expect(
      (await auth(http().get(`/${API_PREFIX}/customers`), workerToken)).status,
    ).toBe(200);
    // 自定义角色不能获得 account:manage，角色管理接口 403
    expect((await auth(http().get(`/${API_PREFIX}/roles`), workerToken)).status).toBe(403);
  });

  it('编辑角色权限后，已分配账号下一次请求即生效（无需重新登录）', async () => {
    const roles = await auth(http().get(`/${API_PREFIX}/roles`), adminToken);
    const custom = roles.body.items.find(
      (role: { code: string }) => role.code === `IT_DISPATCH_${stamp}`,
    );

    const updated = await auth(
      http().put(`/${API_PREFIX}/roles/${custom.id}`),
      adminToken,
    ).send({
      name: custom.name,
      description: custom.description,
      scopes: ['order:view', 'customer:view', 'customer:manage'],
    });
    expect(updated.status).toBe(200);
    expect(updated.body.code).toBe(custom.code);
    expect(updated.body.scopes).toContain('customer:manage');

    const createCustomer = await auth(
      http().post(`/${API_PREFIX}/customers`),
      workerToken,
    ).send({ name: `IT 角色客户 ${stamp}`, contact: '', note: '' });
    expect(createCustomer.status).toBe(201);

    // 停用角色是独立状态操作；已登录账号下一次请求被拒绝
    const disabled = await auth(
      http().patch(`/${API_PREFIX}/roles/${custom.id}/status`),
      adminToken,
    ).send({ isActive: false });
    expect(disabled.status).toBe(200);
    expect(disabled.body.isActive).toBe(false);
    const blocked = await auth(http().get(`/${API_PREFIX}/customers`), workerToken);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('ROLE_INACTIVE');

    // 系统 ADMIN 不可停用
    const system = await auth(
      http().patch(`/${API_PREFIX}/roles/${SYSTEM_ROLE_ID}/status`),
      adminToken,
    ).send({ isActive: false });
    expect(system.status).toBe(403);
    expect(system.body.code).toBe('SYSTEM_ROLE_READONLY');

    // 恢复启用，供后续用例使用
    const enabled = await auth(
      http().patch(`/${API_PREFIX}/roles/${custom.id}/status`),
      adminToken,
    ).send({ isActive: true });
    expect(enabled.status).toBe(200);
    expect(enabled.body.isActive).toBe(true);
  });

  it('已分配角色不可删除；改派后可软删除', async () => {
    const roles = await auth(http().get(`/${API_PREFIX}/roles`), adminToken);
    const custom = roles.body.items.find(
      (role: { code: string }) => role.code === `IT_DISPATCH_${stamp}`,
    );
    expect(custom.assignedUserCount).toBe(1);

    const rejected = await auth(
      http().delete(`/${API_PREFIX}/roles/${custom.id}`),
      adminToken,
    );
    expect(rejected.status).toBe(409);
    expect(rejected.body.code).toBe('ROLE_IN_USE');

    const reassigned = await auth(
      http().patch(`/${API_PREFIX}/users/${workerId}/role`),
      adminToken,
    ).send({ roleId: workerRoleId });
    expect(reassigned.status).toBe(200);

    const removed = await auth(
      http().delete(`/${API_PREFIX}/roles/${custom.id}`),
      adminToken,
    );
    expect(removed.status).toBe(204);

    const after = await auth(http().get(`/${API_PREFIX}/roles`), adminToken);
    expect(after.body.items.some((role: { id: string }) => role.id === custom.id)).toBe(false);
  });

  it('管理员不能修改自己的角色（单管理员也不会自降级）', async () => {
    const roles = await auth(http().get(`/${API_PREFIX}/roles`), adminToken);
    const custom = roles.body.items.find(
      (role: { code: string }) => role.code === `IT_ADMIN_COPY_${stamp}`,
    );
    expect(custom).toBeDefined();

    const changed = await auth(
      http().patch(`/${API_PREFIX}/users/${adminId}/role`),
      adminToken,
    ).send({ roleId: custom.id });
    expect(changed.status).toBe(400);
    expect(changed.body.code).toBe('SELF_ROLE_CHANGE');
  });

  it('并发互相降级只允许一个成功，租户始终保留启用管理员', async () => {
    const roles = await auth(http().get(`/${API_PREFIX}/roles`), adminToken);
    const custom = roles.body.items.find(
      (role: { code: string }) => role.code === `IT_ADMIN_COPY_${stamp}`,
    );
    const raceA = await db.user.create({
      data: {
        tenantId: TEST_TENANT_ID,
        username: raceAName,
        phone: raceAPhone,
        passwordHash: await hash(password),
        role: 'ADMIN',
        roleId: await testRoleId(db, 'ADMIN'),
      },
    });
    const raceB = await db.user.create({
      data: {
        tenantId: TEST_TENANT_ID,
        username: raceBName,
        phone: raceBPhone,
        passwordHash: await hash(password),
        role: 'ADMIN',
        roleId: await testRoleId(db, 'ADMIN'),
      },
    });
    const raceAToken = (await login(raceAPhone)).body.accessToken as string;
    const raceBToken = (await login(raceBPhone)).body.accessToken as string;

    // 暂时停用主管理员，保证并发时恰好只有两个启用管理员
    await db.user.updateMany({ where: { id: adminId }, data: { status: 'INACTIVE' } });
    try {
      const [first, second] = await Promise.all([
        auth(http().patch(`/${API_PREFIX}/users/${raceB.id}/role`), raceAToken).send({
          roleId: custom.id,
        }),
        auth(http().patch(`/${API_PREFIX}/users/${raceA.id}/role`), raceBToken).send({
          roleId: custom.id,
        }),
      ]);
      const statuses = [first.status, second.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 400]);
      const rejected = first.status === 400 ? first : second;
      expect(rejected.body.code).toBe('LAST_ADMIN');

      const activeAdmins = await db.user.count({
        where: { roleId: SYSTEM_ROLE_ID, status: 'ACTIVE', deletedAt: null },
      });
      expect(activeAdmins).toBe(1);
    } finally {
      await db.user.updateMany({ where: { id: adminId }, data: { status: 'ACTIVE' } });
    }
  });

  it('角色变更写审计（创建 / 编辑 / 删除 / 用户改角色）', async () => {
    const waitFor = async (action: string): Promise<void> => {
      for (let index = 0; index < 20; index += 1) {
        const row = await db.eventLog.findFirst({
          where: { actorUsername: adminName, domain: 'auth', action, result: 'ok' },
        });
        if (row) {
          expect(row.result).toBe('ok');
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      throw new Error(`未找到审计动作 ${action}`);
    };
    await waitFor('create-role');
    await waitFor('update-role');
    await waitFor('change-role-status');
    await waitFor('delete-role');
    await waitFor('clone-role');
    await waitFor('change-user-role');
  });
});
