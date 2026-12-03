import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from '@node-rs/argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { API_PREFIX } from '../src/common/api-prefix.js';
import { PrismaService } from '../src/common/prisma.service.js';
import { scopedClient, TEST_TENANT_ID, testPhone, testRoleId } from './helpers.js';

// 供应商列表排序（design/supplier.md §5 / §6）：
// 创建日期表头正 / 倒序，默认倒序；两条档案显式设置不同创建时间以断言相对顺序。
// 使用一次性测试账号（it- 前缀）与供应商名（it-supplier- 前缀），测试结束清理。

describe('供应商列表排序（契约/集成）', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let db: PrismaService['client'];
  let accessToken: string;
  let userId: string;
  const username = `it-supplier-user-${Date.now()}`;
  const password = 'Secret#12345';
  const namePrefix = `it-supplier-${Date.now()}`;
  const olderName = `${namePrefix}-older`;
  const newerName = `${namePrefix}-newer`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix(API_PREFIX);
    await app.init();
    prisma = app.get(PrismaService);
    db = scopedClient(prisma.client);
    const user = await db.user.create({
      data: {
        tenantId: TEST_TENANT_ID,
        username,
        phone: testPhone(username),
        passwordHash: await hash(password),
        role: 'SALES',
        roleId: await testRoleId(db, 'SALES'),
      },
    });
    userId = user.id;
    const login = await request(app.getHttpServer()).post(`/${API_PREFIX}/auth/login`).send({
      phone: testPhone(username),
      password,
      rememberMe: false,
    });
    accessToken = login.body.accessToken as string;
  });

  afterAll(async () => {
    await db.supplier.deleteMany({ where: { name: { startsWith: 'it-supplier-' } } });
    await db.user.deleteMany({ where: { username: { startsWith: 'it-supplier-user-' } } });
    await db.role.deleteMany({ where: { code: { startsWith: 'IT_SUPPLIER_SELF_' } } });
    await db.eventLog.deleteMany({ where: { actorUsername: username } });
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const auth = (req: request.Test): request.Test => req.set('Authorization', `Bearer ${accessToken}`);

  it('编号跨 5 位边界：已有 SP-99999 时仍能生成更大编号', async () => {
    const boundaryName = `it-supplier-boundary-${Date.now()}`;
    const existing = await db.supplier.findFirst({ where: { code: 'SP-99999' } });
    if (!existing) {
      await db.supplier.create({
        data: {
          tenantId: TEST_TENANT_ID,
          code: 'SP-99999',
          name: boundaryName,
          ownerId: userId,
          ownerName: username,
        },
      });
    }
    const res = await auth(http().post(`/${API_PREFIX}/suppliers`)).send({ name: boundaryName });
    expect(res.status).toBe(201);
    expect(String(res.body.code)).toMatch(/^SP-\d{6,}$/);
    expect(Number(String(res.body.code).slice(3))).toBeGreaterThan(99999);
  });

  it('sortOrder 按创建日期正 / 倒序返回，默认倒序', async () => {
    const older = await auth(http().post(`/${API_PREFIX}/suppliers`)).send({ name: olderName });
    const newer = await auth(http().post(`/${API_PREFIX}/suppliers`)).send({ name: newerName });
    expect(older.status).toBe(201);
    expect(newer.status).toBe(201);

    // 显式错开创建时间，避免同一毫秒插入导致顺序不确定
    await db.supplier.updateMany({
      where: { id: older.body.id as string },
      data: { createdAt: new Date('2026-01-01T00:00:00.000Z') },
    });
    await db.supplier.updateMany({
      where: { id: newer.body.id as string },
      data: { createdAt: new Date('2026-01-02T00:00:00.000Z') },
    });

    const asc = await auth(http().get(`/${API_PREFIX}/suppliers`)).query({
      name: namePrefix,
      sortBy: 'createdAt',
      sortOrder: 'asc',
      page: 1,
      pageSize: 10,
    });
    expect(asc.status).toBe(200);
    expect(asc.body.items.map((item: { name: string }) => item.name)).toEqual([olderName, newerName]);

    const desc = await auth(http().get(`/${API_PREFIX}/suppliers`)).query({
      name: namePrefix,
      sortBy: 'createdAt',
      sortOrder: 'desc',
      page: 1,
      pageSize: 10,
    });
    expect(desc.status).toBe(200);
    expect(desc.body.items.map((item: { name: string }) => item.name)).toEqual([newerName, olderName]);

    const fallback = await auth(http().get(`/${API_PREFIX}/suppliers`)).query({
      name: namePrefix,
      page: 1,
      pageSize: 10,
    });
    expect(fallback.status).toBe(200);
    expect(fallback.body.items.map((item: { name: string }) => item.name)).toEqual([
      newerName,
      olderName,
    ]);
  });

  it('数据范围：查看仅本人时列表不返回他人供应商，详情 404，写 403', async () => {
    const stamp = Date.now();
    const role = await db.role.create({
      data: {
        tenantId: TEST_TENANT_ID,
        code: `IT_SUPPLIER_SELF_${stamp}`,
        name: `IT 供应商仅本人 ${stamp}`,
      },
    });
    await db.rolePermission.createMany({
      data: ['supplier:view', 'supplier:manage'].map((scope) => ({
        tenantId: TEST_TENANT_ID,
        roleId: role.id,
        scope,
      })),
    });
    await db.roleDataScope.createMany({
      data: [
        { tenantId: TEST_TENANT_ID, roleId: role.id, scope: 'supplier:view', scopeType: 'SELF' },
        { tenantId: TEST_TENANT_ID, roleId: role.id, scope: 'supplier:manage', scopeType: 'SELF' },
      ],
    });
    const selfUsername = `it-supplier-user-self-${stamp}`;
    await db.user.create({
      data: {
        tenantId: TEST_TENANT_ID,
        username: selfUsername,
        phone: testPhone(selfUsername),
        passwordHash: await hash(password),
        role: 'SALES',
        roleId: role.id,
      },
    });
    const login = await request(app.getHttpServer())
      .post(`/${API_PREFIX}/auth/login`)
      .send({ phone: testPhone(selfUsername), password, rememberMe: false });
    expect(login.status).toBe(200);
    const selfToken = login.body.accessToken as string;

    const createdRes = await auth(http().post(`/${API_PREFIX}/suppliers`)).send({
      name: `${namePrefix}-数据范围`,
    });
    expect(createdRes.status).toBe(201);
    expect(createdRes.body.ownerId).toBeTruthy();
    expect(createdRes.body.ownerName).toBe(username);

    const list = await request(app.getHttpServer())
      .get(`/${API_PREFIX}/suppliers`)
      .query({ page: 1, pageSize: 20 })
      .set('Authorization', `Bearer ${selfToken}`);
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(0);

    const detail = await request(app.getHttpServer())
      .get(`/${API_PREFIX}/suppliers/${createdRes.body.id}`)
      .set('Authorization', `Bearer ${selfToken}`);
    expect(detail.status).toBe(404);

    const update = await request(app.getHttpServer())
      .put(`/${API_PREFIX}/suppliers/${createdRes.body.id}`)
      .set('Authorization', `Bearer ${selfToken}`)
      .send({ name: `${namePrefix}-越权`, contact: '', note: '' });
    expect(update.status).toBe(403);
    expect(update.body.code).toBe('DATA_SCOPE_FORBIDDEN');

    const status = await request(app.getHttpServer())
      .patch(`/${API_PREFIX}/suppliers/${createdRes.body.id}/status`)
      .set('Authorization', `Bearer ${selfToken}`)
      .send({ status: 'inactive' });
    expect(status.status).toBe(403);
  });
});
