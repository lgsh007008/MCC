import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from '@node-rs/argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { API_PREFIX } from '../src/common/api-prefix.js';
import { PrismaService } from '../src/common/prisma.service.js';
import { scopedClient, testPhone } from './helpers.js';

// 平台运营与多租户（design/租户.md §10 / design/账号与权限.md §6）：
// 平台登录 → 开通租户（两步）→ 租户管理员额度 → 功能闸门 → 身份互斥 → 停用即时失效 → 平台审计。

describe('平台运营与多租户（契约/集成）', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let platformToken = '';
  let tenantToken = '';
  let tenantId = '';
  let tenantCode = '';
  let planId = '';
  let extensionId = '';
  let extensionCode = '';
  const stamp = Date.now();
  const platformUsername = `it-ops-${stamp}`;
  const platformPassword = 'Secret#12345';
  const tenantAdminName = 'admin';
  const tenantAdminPhone = `132${String(stamp).slice(-8)}`;
  const tenantAdminPassword = 'Secret#12345';
  const planName = `it-plan-${stamp}`;
  const tenantName = `it-tenant-${stamp}`;

  const http = () => request(app.getHttpServer());
  const ops = (req: request.Test) => req.set('Authorization', `Bearer ${platformToken}`);
  const tenant = (req: request.Test) => req.set('Authorization', `Bearer ${tenantToken}`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix(API_PREFIX);
    await app.init();
    prisma = app.get(PrismaService);

    await prisma.client.platformUser.create({
      data: {
        username: platformUsername,
        passwordHash: await hash(platformPassword),
        role: 'PLATFORM_ADMIN',
      },
    });
    const login = await http().post(`/${API_PREFIX}/ops/auth/login`).send({
      username: platformUsername,
      password: platformPassword,
      rememberMe: false,
    });
    expect(login.status).toBe(200);
    platformToken = login.body.accessToken as string;
  });

  afterAll(async () => {
    const db = scopedClient(prisma.client, tenantId || 'it-tenant');
    await db.refreshToken.deleteMany({});
    await db.eventLog.deleteMany({ where: { actorUsername: { startsWith: 'it-' } } });
    await db.user.deleteMany({ where: { username: { startsWith: 'it-' } } }).catch(() => undefined);
    await db.user.deleteMany({ where: { username: tenantAdminName } }).catch(() => undefined);
    await prisma.client.tenantFeature.deleteMany({ where: { tenantId } }).catch(() => undefined);
    await prisma.client.tenant.deleteMany({ where: { id: tenantId } }).catch(() => undefined);
    const plan = await prisma.client.plan.findFirst({ where: { name: planName } });
    if (plan) {
      await prisma.client.planFeature.deleteMany({ where: { planId: plan.id } });
      await prisma.client.plan.deleteMany({ where: { id: plan.id } });
    }
    await prisma.client.platformEventLog.deleteMany({
      where: { actorUsername: platformUsername },
    });
    await prisma.client.platformRefreshToken.deleteMany({
      where: { platformUser: { username: platformUsername } },
    }).catch(() => undefined);
    await prisma.client.platformUser.deleteMany({ where: { username: platformUsername } });
    await app.close();
  });

  it('平台账号不能访问租户业务接口，租户令牌也不能访问 /ops', async () => {
    const opsOnBusiness = await ops(http().get(`/${API_PREFIX}/sale-orders`));
    expect(opsOnBusiness.status).toBe(401);
  });

  it('新建套餐并开通租户：编号 TN-#####，开通只建租户', async () => {
    const idempotencyKey = `it-plan-idem-${stamp}`;
    const plan = await ops(http().post(`/${API_PREFIX}/ops/plans`))
      .set('Idempotency-Key', idempotencyKey)
      .send({
        name: planName,
        maxAccounts: 1,
        note: '集成测试套餐',
      });
    expect(plan.status).toBe(201);
    planId = plan.body.id as string;

    // 套餐创建幂等：同 Idempotency-Key 重复提交返回同一套餐，不因重名报 409
    const duplicate = await ops(http().post(`/${API_PREFIX}/ops/plans`))
      .set('Idempotency-Key', idempotencyKey)
      .send({ name: planName, maxAccounts: 1, note: '集成测试套餐' });
    expect(duplicate.status).toBe(201);
    expect(duplicate.body.id).toBe(planId);

    const subdomain = `t${String(stamp).slice(-8)}`;
    // 编号生成取业务段最大流水 +1。先补齐模块绑定租户（TN-00001 / TN-00002 / TN-00003），
    // 确保本用例新建的租户落在非绑定编号上；否则并行 / 前置用例留下的编号会
    // 让“非绑定租户”相关断言随执行顺序漂移。占位租户若由本用例创建，用完即删。
    const placeholderCodes = ['TN-00001', 'TN-00002', 'TN-00003'];
    const createdPlaceholders: string[] = [];
    for (const code of placeholderCodes) {
      const exists = await prisma.client.tenant.findUnique({ where: { code } });
      if (!exists) {
        await prisma.client.tenant.create({
          data: { code, name: `it-占位-${code}-${stamp}`, planId, status: 'ACTIVE' },
        });
        createdPlaceholders.push(code);
      }
    }
    const created = await ops(http().post(`/${API_PREFIX}/ops/tenants`)).send({
      name: tenantName,
      planId,
      subdomain,
      note: '集成测试租户',
    });
    if (createdPlaceholders.length > 0) {
      await prisma.client.tenant.deleteMany({
        where: { code: { in: createdPlaceholders } },
      });
    }
    expect(created.status).toBe(201);
    expect(created.body.code).toMatch(/^TN-\d{5}$/);
    expect(Number.parseInt(String(created.body.code).slice('TN-'.length), 10)).toBeLessThan(90001);
    expect(created.body.subdomain).toBe(subdomain);
    tenantId = created.body.id as string;
    tenantCode = created.body.code as string;

    const admins = await ops(http().get(`/${API_PREFIX}/ops/tenants/${tenantId}/admins`));
    expect(admins.status).toBe(200);
    expect(admins.body.total).toBe(0);
  });

  it('业务段不受测试租户影响：TN-90001 存在时仍生成业务段编号', async () => {
    const created = await ops(http().post(`/${API_PREFIX}/ops/tenants`)).send({
      name: `it-业务段-${stamp}`,
      planId,
    });
    expect(created.status).toBe(201);
    const number = Number.parseInt(String(created.body.code).slice('TN-'.length), 10);
    expect(number).toBeLessThan(90001);
    await prisma.client.tenant.deleteMany({ where: { id: created.body.id as string } });
  });

  it('业务段用尽：已有 TN-90000 时新建返回 409 TENANT_CODE_EXHAUSTED', async () => {
    let boundaryCreated = false;
    const boundary = await prisma.client.tenant.findUnique({ where: { code: 'TN-90000' } });
    if (!boundary) {
      await prisma.client.tenant.create({
        data: { code: 'TN-90000', name: `it-业务段边界-${stamp}`, planId, status: 'ACTIVE' },
      });
      boundaryCreated = true;
    }

    try {
      const created = await ops(http().post(`/${API_PREFIX}/ops/tenants`)).send({
        name: `it-业务段用尽-${stamp}`,
        planId,
      });
      expect(created.status).toBe(409);
      expect(created.body.code).toBe('TENANT_CODE_EXHAUSTED');
    } finally {
      if (boundaryCreated) {
        await prisma.client.tenant.deleteMany({ where: { code: 'TN-90000' } });
      }
    }
  });

  it('补建租户管理员：首建成功，超出套餐额度 409 QUOTA_EXCEEDED', async () => {
    const first = await ops(http().post(`/${API_PREFIX}/ops/tenants/${tenantId}/admins`)).send({
      username: tenantAdminName,
      phone: tenantAdminPhone,
      password: tenantAdminPassword,
    });
    expect(first.status).toBe(201);
    // 本用例重点是租户/功能链路，先在库内清掉首登改密标记（改密流程由 auth/user 用例覆盖）
    await scopedClient(prisma.client, tenantId).user.updateMany({
      where: { username: tenantAdminName },
      data: { mustChangePassword: false },
    });

    const second = await ops(http().post(`/${API_PREFIX}/ops/tenants/${tenantId}/admins`)).send({
      username: `it-extra-${stamp}`,
      phone: testPhone(`it-extra-${stamp}`),
      password: tenantAdminPassword,
    });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('QUOTA_EXCEEDED');

    const counts = await ops(
      http().get(`/${API_PREFIX}/ops/tenant-account-counts`).query({ tenantIds: tenantId }),
    );
    expect(counts.status).toBe(200);
    expect(counts.body.items).toEqual([{ tenantId, accountCount: 1 }]);
  });

  it('扩展是唯一启用源：新租户无扩展，模块适用性拒绝非绑定租户', async () => {
    const prefix = tenantCode.toLowerCase().replace(/[^a-z0-9]/g, '');
    const initial = await ops(
      http().get(`/${API_PREFIX}/ops/tenants/${tenantId}/extensions`),
    );
    expect(initial.status).toBe(200);
    expect(initial.body.items).toHaveLength(0);

    // 六模块绑定 TN-00001（ADR-017）：其他租户经 API 登记返回 400
    const notAvailable = await ops(
      http().post(`/${API_PREFIX}/ops/tenants/${tenantId}/extensions`),
    ).send({
      name: '销售单',
      moduleKey: 'order',
      extensionCode: `${prefix}_order`,
    });
    expect(notAvailable.status).toBe(400);
    expect(notAvailable.body.code).toBe('MODULE_NOT_AVAILABLE');
  });

  it('可登记模块按可用性过滤：非绑定租户为空，TN-00001 七个，TN-00002 仅包装设计', async () => {
    const none = await ops(
      http().get(`/${API_PREFIX}/ops/tenants/${tenantId}/extension-modules`),
    );
    expect(none.status).toBe(200);
    expect(none.body.items).toEqual([]);

    let boundId = '';
    let boundCreated = false;
    const existing = await prisma.client.tenant.findUnique({ where: { code: 'TN-00001' } });
    if (existing) {
      boundId = existing.id;
    } else {
      const bound = await prisma.client.tenant.create({
        data: { code: 'TN-00001', name: `it-绑定-${stamp}`, planId, status: 'ACTIVE' },
      });
      boundId = bound.id;
      boundCreated = true;
    }
    const available = await ops(
      http().get(`/${API_PREFIX}/ops/tenants/${boundId}/extension-modules`),
    );
    expect(available.status).toBe(200);
    expect(
      available.body.items.map((item: { moduleKey: string }) => item.moduleKey),
    ).toEqual([
      'order',
      'customer',
      'purchase',
      'supplier',
      'production',
      'finance',
      'sawmill_workbench',
    ]);

    if (boundCreated) {
      await prisma.client.tenant.deleteMany({ where: { id: boundId } });
    }

    let packagingId = '';
    let packagingCreated = false;
    const existingPackaging = await prisma.client.tenant.findUnique({
      where: { code: 'TN-00002' },
    });
    if (existingPackaging) {
      packagingId = existingPackaging.id;
    } else {
      const created = await prisma.client.tenant.create({
        data: { code: 'TN-00002', name: `it-包装-${stamp}`, planId, status: 'ACTIVE' },
      });
      packagingId = created.id;
      packagingCreated = true;
    }
    const packagingAvailable = await ops(
      http().get(`/${API_PREFIX}/ops/tenants/${packagingId}/extension-modules`),
    );
    expect(packagingAvailable.status).toBe(200);
    expect(
      packagingAvailable.body.items.map((item: { moduleKey: string }) => item.moduleKey),
    ).toEqual(['packaging']);

    if (packagingCreated) {
      await prisma.client.tenant.deleteMany({ where: { id: packagingId } });
    }
  });

  it('订单启用校验客户依赖：缺客户 400，补客户后启用成功；同模块第二启用 409；跨租户不可编辑', async () => {
    const prefix = tenantCode.toLowerCase().replace(/[^a-z0-9]/g, '');
    extensionCode = `${prefix}_order`;
    // 测试租户无适用模块，按运营开通的等效路径直接落库（生产路径经 API 登记适用模块）；
    // 先以 DISABLED 草稿落库，再经 API 启用，触发能力契约校验。
    const draft = await prisma.client.tenantFeatureDefinition.create({
      data: {
        tenantId,
        extensionCode,
        moduleKey: 'order',
        name: '销售单',
        status: 'DISABLED',
      },
    });

    // 订单依赖客户目录能力（ADR-018）：租户未启用客户模块时拒绝启用
    const missing = await ops(
      http().patch(`/${API_PREFIX}/ops/tenants/${tenantId}/extensions/${draft.id}/status`),
    ).send({ status: 'active' });
    expect(missing.status).toBe(400);
    expect(missing.body.code).toBe('ABILITY_MISSING');

    // 先登记客户扩展（直接落库），再启用订单
    await prisma.client.tenantFeatureDefinition.create({
      data: {
        tenantId,
        extensionCode: `${prefix}_customer`,
        moduleKey: 'customer',
        name: '客户档案',
        status: 'ACTIVE',
      },
    });
    const enabled = await ops(
      http().patch(`/${API_PREFIX}/ops/tenants/${tenantId}/extensions/${draft.id}/status`),
    ).send({ status: 'active' });
    expect(enabled.status).toBe(200);
    expect(enabled.body.status).toBe('active');
    extensionId = draft.id;

    // 同模块第二个启用中的扩展被拒绝：先落库 DISABLED，再经 API 激活触发 409
    const duplicate = await prisma.client.tenantFeatureDefinition.create({
      data: {
        tenantId,
        extensionCode: `${prefix}_order_copy`,
        moduleKey: 'order',
        name: '销售单副本',
        status: 'DISABLED',
      },
    });
    const activate = await ops(
      http().patch(`/${API_PREFIX}/ops/tenants/${tenantId}/extensions/${duplicate.id}/status`),
    ).send({ status: 'active' });
    expect(activate.status).toBe(409);
    expect(activate.body.code).toBe('EXTENSION_MODULE_ACTIVE');
    await prisma.client.tenantFeatureDefinition.delete({ where: { id: duplicate.id } });

    // TN-00001 的扩展不能被当前租户路径编辑
    const other = await prisma.client.tenantFeatureDefinition.findFirst({
      where: { tenantId: 'default', moduleKey: 'order' },
    });
    if (other) {
      const crossTenant = await ops(
        http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/extensions/${other.id}`),
      ).send({ name: '越权修改' });
      expect(crossTenant.status).toBe(404);
    }
  });

  it('租户登录：扩展下发已启用模块；未启用模块接口被闸门拒绝', async () => {
    const login = await http().post(`/${API_PREFIX}/auth/login`).send({
      phone: tenantAdminPhone,
      password: tenantAdminPassword,
      rememberMe: false,
    });
    expect(login.status).toBe(200);
    tenantToken = login.body.accessToken as string;
    expect(login.body.extensions).toEqual([
      expect.objectContaining({ extensionCode, moduleKey: 'order', name: '销售单' }),
      expect.objectContaining({ moduleKey: 'customer', name: '客户档案' }),
    ]);

    expect((await tenant(http().get(`/${API_PREFIX}/sale-orders`))).status).toBe(200);
    expect((await tenant(http().get(`/${API_PREFIX}/customers`))).status).toBe(200);
    const supplier = await tenant(http().get(`/${API_PREFIX}/suppliers`));
    expect(supplier.status).toBe(403);
    expect(supplier.body.code).toBe('FEATURE_DISABLED');

    const tenantOnOps = await tenant(http().get(`/${API_PREFIX}/ops/tenants`));
    expect(tenantOnOps.status).toBe(401);
  });

  it('停用扩展后订单接口被模块闸门拒绝，启用后恢复', async () => {
    const disabled = await ops(
      http().patch(`/${API_PREFIX}/ops/tenants/${tenantId}/extensions/${extensionId}/status`),
    ).send({ status: 'disabled' });
    expect(disabled.status).toBe(200);
    expect(disabled.body.status).toBe('disabled');

    const blocked = await tenant(http().get(`/${API_PREFIX}/sale-orders`));
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('FEATURE_DISABLED');

    const enabled = await ops(
      http().patch(`/${API_PREFIX}/ops/tenants/${tenantId}/extensions/${extensionId}/status`),
    ).send({ status: 'active' });
    expect(enabled.status).toBe(200);
    expect((await tenant(http().get(`/${API_PREFIX}/sale-orders`))).status).toBe(200);
  });

  it('菜单设置按菜单项配置：隐藏单项不影响接口，登录下发 menuSettings', async () => {
    const view = await ops(
      http().get(`/${API_PREFIX}/ops/tenants/${tenantId}/menu-settings`),
    );
    expect(view.status).toBe(200);
    const sales = (view.body.groups as Array<Record<string, unknown>>).find(
      (group) => group.key === 'sales',
    );
    expect(sales).toBeDefined();
    expect(
      (sales?.items as Array<Record<string, unknown>>).map((item) => item.key),
    ).toEqual(['order.list', 'customer.list']);

    const hidden = await ops(
      http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/menu-settings`),
    ).send({
      groups: [{ key: 'sales', sort: 20, visible: true }],
      items: [
        { key: 'order.list', sort: 10, visible: false },
        { key: 'customer.list', sort: 20, visible: true },
      ],
    });
    expect(hidden.status).toBe(200);

    const hiddenLogin = await http().post(`/${API_PREFIX}/auth/login`).send({
      phone: tenantAdminPhone,
      password: tenantAdminPassword,
      rememberMe: false,
    });
    expect(hiddenLogin.status).toBe(200);
    expect(hiddenLogin.body.extensions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ extensionCode, moduleKey: 'order' }),
        expect.objectContaining({ moduleKey: 'customer' }),
      ]),
    );
    expect(hiddenLogin.body.menuSettings.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'order.list', sort: 10, visible: false }),
      ]),
    );
    const hiddenToken = hiddenLogin.body.accessToken as string;
    expect(
      (await http().get(`/${API_PREFIX}/sale-orders`).set('Authorization', `Bearer ${hiddenToken}`))
        .status,
    ).toBe(200);

    const invalid = await ops(
      http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/menu-settings`),
    ).send({
      groups: [{ key: 'nope', sort: 1, visible: true }],
      items: [],
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe('INVALID_MENU_NODE');

    const shown = await ops(
      http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/menu-settings`),
    ).send({
      groups: [{ key: 'sales', sort: 20, visible: true }],
      items: [
        { key: 'order.list', sort: 5, visible: true },
        { key: 'customer.list', sort: 20, visible: true },
      ],
    });
    expect(shown.status).toBe(200);

    const shownLogin = await http().post(`/${API_PREFIX}/auth/login`).send({
      phone: tenantAdminPhone,
      password: tenantAdminPassword,
      rememberMe: false,
    });
    expect(shownLogin.status).toBe(200);
    expect(shownLogin.body.menuSettings.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'order.list', sort: 5, visible: true }),
      ]),
    );
    expect(shownLogin.body.extensions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ extensionCode, moduleKey: 'order' }),
        expect.objectContaining({ moduleKey: 'customer' }),
      ]),
    );
    tenantToken = shownLogin.body.accessToken as string;
  });

  it('行业包机制休眠：列表为空、新建 PACKAGE_EMPTY、安装不存在包 404、包装设计拒绝非绑定租户登记', async () => {
    const list = await ops(http().get(`/${API_PREFIX}/ops/packages`));
    expect(list.status).toBe(200);
    expect(list.body.items).toEqual([]);

    const created = await ops(http().post(`/${API_PREFIX}/ops/packages`)).send({
      packageKey: 'wood_packaging',
      name: '木包装全链路包',
    });
    expect(created.status).toBe(400);
    expect(created.body.code).toBe('PACKAGE_EMPTY');

    const install = await ops(
      http().post(`/${API_PREFIX}/ops/tenants/${tenantId}/packages`),
    ).send({ packageKey: 'wood_packaging' });
    expect(install.status).toBe(404);

    // 包装设计归 TN-00002：当前租户经扩展登记接口一律 400
    const prefix = tenantCode.toLowerCase().replace(/[^a-z0-9]/g, '');
    const manual = await ops(
      http().post(`/${API_PREFIX}/ops/tenants/${tenantId}/extensions`),
    ).send({
      name: '包装设计',
      moduleKey: 'packaging',
      extensionCode: `${prefix}_packaging`,
    });
    expect(manual.status).toBe(400);
    expect(manual.body.code).toBe('MODULE_NOT_AVAILABLE');
  });

  it('租户首页模式：只接受启用中模块，停用后自动回到通用首页，登录响应下发', async () => {
    const setHome = (mode: 'generic' | 'module', moduleKey: string | null) =>
      ops(http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/home`)).send({ mode, moduleKey });

    const unsupported = await setHome('module', 'nope');
    expect(unsupported.status).toBe(400);
    expect(unsupported.body.code).toBe('UNSUPPORTED_MODULE');

    const notActive = await setHome('module', 'finance');
    expect(notActive.status).toBe(400);
    expect(notActive.body.code).toBe('MODULE_NOT_ACTIVE');

    // 模式与模块标识必须匹配：模块模式必须指定模块，通用首页不能带模块
    expect((await setHome('module', null)).status).toBe(400);
    expect((await setHome('generic', 'customer')).status).toBe(400);

    const set = await setHome('module', 'customer');
    expect(set.status).toBe(200);
    expect(set.body.homeMode).toBe('module');
    expect(set.body.homeModuleKey).toBe('customer');
    expect(set.body.homeTabTitle).toBe('');

    // 首页标签名：trim 后保存；超长拒绝；纯空白按自动处理
    const titled = await ops(http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/home`)).send({
      mode: 'module',
      moduleKey: 'customer',
      homeTabTitle: '  客户首页  ',
    });
    expect(titled.status).toBe(200);
    expect(titled.body.homeTabTitle).toBe('客户首页');

    const tooLong = await ops(http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/home`)).send({
      mode: 'module',
      moduleKey: 'customer',
      homeTabTitle: '一二三四五六七八九十一二三四五六七',
    });
    expect(tooLong.status).toBe(400);

    const login = await http().post(`/${API_PREFIX}/auth/login`).send({
      phone: tenantAdminPhone,
      password: tenantAdminPassword,
      rememberMe: false,
    });
    expect(login.status).toBe(200);
    expect(login.body.homeMode).toBe('module');
    expect(login.body.homeModuleKey).toBe('customer');
    expect(login.body.homeTabTitle).toBe('客户首页');

    const blank = await ops(http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/home`)).send({
      mode: 'module',
      moduleKey: 'customer',
      homeTabTitle: '   ',
    });
    expect(blank.status).toBe(200);
    expect(blank.body.homeTabTitle).toBe('');

    const restoreTitle = await ops(http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/home`)).send({
      mode: 'module',
      moduleKey: 'customer',
      homeTabTitle: '客户首页',
    });
    expect(restoreTitle.status).toBe(200);

    // 停用首页模块 → 自动回到通用首页，避免指向已关闭模块
    const list = await ops(http().get(`/${API_PREFIX}/ops/tenants/${tenantId}/extensions`));
    const customer = (list.body.items as Array<{ id: string; moduleKey: string }>).find(
      (item) => item.moduleKey === 'customer',
    );
    expect(customer).toBeDefined();
    const disabled = await ops(
      http().patch(`/${API_PREFIX}/ops/tenants/${tenantId}/extensions/${customer?.id}/status`),
    ).send({ status: 'disabled' });
    expect(disabled.status).toBe(200);

    const detail = await ops(http().get(`/${API_PREFIX}/ops/tenants/${tenantId}`));
    expect(detail.status).toBe(200);
    expect(detail.body.homeMode).toBe('generic');
    expect(detail.body.homeModuleKey).toBeNull();
    expect(detail.body.homeTabTitle).toBe('');
  });

  it('改套餐即时生效且不影响业务模块；包装设计过渡期仍走功能门；停用租户后旧令牌立即失效', async () => {
    const plans = await ops(http().get(`/${API_PREFIX}/ops/plans`));
    const standard = (plans.body.items as Array<{ id: string; name: string }>).find(
      (item) => item.name === '标准版',
    );
    expect(standard).toBeDefined();
    const changed = await ops(http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/plan`)).send({
      planId: standard?.id,
    });
    expect(changed.status).toBe(200);
    expect(changed.body.planId).toBe(standard?.id);
    // 业务模块不受套餐影响：扩展仍是唯一启用源
    expect((await tenant(http().get(`/${API_PREFIX}/sale-orders`))).status).toBe(200);

    // 停用：epoch + 1，旧访问令牌立即被拒；停用期间登录统一失败提示
    const suspended = await ops(
      http().patch(`/${API_PREFIX}/ops/tenants/${tenantId}/status`),
    ).send({ status: 'suspended' });
    expect(suspended.status).toBe(200);
    expect(suspended.body.status).toBe('suspended');

    const stale = await tenant(http().get(`/${API_PREFIX}/sale-orders`));
    expect(stale.status).toBe(401);
    expect(stale.body.code).toBe('TENANT_SUSPENDED');

    const login = await http().post(`/${API_PREFIX}/auth/login`).send({
      phone: tenantAdminPhone,
      password: tenantAdminPassword,
      rememberMe: false,
    });
    expect(login.status).toBe(401);
    expect(login.body.code).toBe('INVALID_CREDENTIALS');

    // 启用后 epoch 不复位，旧令牌仍不可用
    await ops(http().patch(`/${API_PREFIX}/ops/tenants/${tenantId}/status`)).send({
      status: 'active',
    });
    expect((await tenant(http().get(`/${API_PREFIX}/sale-orders`))).status).toBe(401);
  });

  it('平台审计记录租户开通与启停，且可按目标租户筛选', async () => {
    const logs = await ops(
      http().get(`/${API_PREFIX}/ops/audit-logs`).query({ targetTenant: tenantCode, pageSize: 100 }),
    );
    expect(logs.status).toBe(200);
    const actions = (logs.body.items as Array<{ action: string }>).map((item) => item.action);
    expect(actions).toContain('create-tenant');
    expect(actions).toContain('change-tenant-status');
    expect(JSON.stringify(logs.body)).not.toContain(platformPassword);
  });
});

// 占位结束：无未使用变量。
