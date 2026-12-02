import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from '@node-rs/argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { API_PREFIX } from '../src/common/api-prefix.js';
import { PrismaService } from '../src/common/prisma.service.js';
import { RedisService } from '../src/common/redis.service.js';
import { TenantService } from '../src/modules/tenant/index.js';
import { scopedClient, TEST_TENANT_ID, testRoleId } from './helpers.js';

// 经营工作台上下文（product/workbench.md R-工作台-001 / design/workbench.md §3）：
// 扩展未启用返回 FEATURE_DISABLED；无 workbench:view 返回 403；启用时只返回卡片目录。
describe('经营工作台上下文（契约/集成）', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let db: PrismaService['client'];
  let tenantService: TenantService;
  let adminToken: string;
  let workerToken: string;
  let adminName: string;
  let workerName: string;
  const stamp = Date.now();
  const password = 'Secret#12345';
  const adminPhone = `139${String(stamp).slice(-8)}`;
  const workerPhone = `138${String(stamp).slice(-8)}`;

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

    adminName = `it-workbench-admin-${stamp}`;
    workerName = `it-workbench-worker-${stamp}`;
    await db.user.create({
      data: {
        tenantId: TEST_TENANT_ID,
        username: adminName,
        phone: adminPhone,
        passwordHash: await hash(password),
        role: 'ADMIN',
        roleId: await testRoleId(db, 'ADMIN'),
      },
    });
    await db.user.create({
      data: {
        tenantId: TEST_TENANT_ID,
        username: workerName,
        phone: workerPhone,
        passwordHash: await hash(password),
        role: 'WORKER',
        roleId: await testRoleId(db, 'WORKER'),
      },
    });
    adminToken = (await login(adminPhone)).body.accessToken as string;
    workerToken = (await login(workerPhone)).body.accessToken as string;
  });

  afterAll(async () => {
    await db.user.deleteMany({ where: { username: { in: [adminName, workerName] } } });
    await db.eventLog.deleteMany({ where: { actorUsername: adminName } });
    await app.close();
  });

  it('启用扩展且具备 workbench:view 时返回卡片目录，不含业务数据', async () => {
    const res = await auth(
      http().get(`/${API_PREFIX}/workbench/context`),
      adminToken,
    );
    expect(res.status).toBe(200);
    expect(res.body.cards.map((card: { key: string }) => card.key)).toEqual([
      'finance.summary',
      'production.batches',
      'inventory.summary',
      'order.recent',
      'purchase.recent',
    ]);
    expect(res.body.cards[0]).not.toHaveProperty('amount');
    expect(res.body).not.toHaveProperty('tenantId');
  });

  it('无 workbench:view 返回 403', async () => {
    const res = await auth(
      http().get(`/${API_PREFIX}/workbench/context`),
      workerToken,
    );
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('扩展停用后返回 FEATURE_DISABLED，恢复后可用', async () => {
    const extension = await db.tenantFeatureDefinition.findFirst({
      where: { tenantId: TEST_TENANT_ID, moduleKey: 'sawmill_workbench' },
    });
    expect(extension).toBeTruthy();
    await tenantService.setExtensionStatus(TEST_TENANT_ID, extension!.id, {
      status: 'disabled',
    });

    const disabled = await auth(
      http().get(`/${API_PREFIX}/workbench/context`),
      adminToken,
    );
    expect(disabled.status).toBe(403);
    expect(disabled.body.code).toBe('FEATURE_DISABLED');

    await tenantService.setExtensionStatus(TEST_TENANT_ID, extension!.id, {
      status: 'active',
    });
    const restored = await auth(
      http().get(`/${API_PREFIX}/workbench/context`),
      adminToken,
    );
    expect(restored.status).toBe(200);
  });
});
