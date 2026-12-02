import 'reflect-metadata';
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from '@node-rs/argon2';
import request from 'supertest';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { API_PREFIX } from '../src/common/api-prefix.js';
import { PrismaService } from '../src/common/prisma.service.js';

// 租户子域与品牌（R-租户-006 / ADR-019 / design/租户.md §10）：
// 品牌保存 / 回读 / 回退、子域格式与保留词、公开接口按 Host 返回、基域为空与未知 / 停用子域 404。
// 使用独立租户，避免与其它 spec 的子域配置互相干扰。

const BASE_DOMAIN = 'branding.test';
const PASSWORD = 'Secret#12345';

describe('租户子域与品牌（契约/集成）', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let platformToken = '';
  let tenantId = '';
  let otherTenantId = '';
  const stamp = Date.now();
  const platformUsername = `it-brand-ops-${stamp}`;
  const tenantName = `it-brand-${stamp}`;
  const tenantCode = `TN-9${String(stamp % 10000).padStart(4, '0')}`;
  const otherTenantCode = `TN-8${String((stamp + 1) % 10000).padStart(4, '0')}`;
  const subdomain = `brand${String(stamp).slice(-6)}`;
  const otherSubdomain = `other${String(stamp).slice(-6)}`;

  const http = () => request(app.getHttpServer());
  const ops = (req: request.Test) => req.set('Authorization', `Bearer ${platformToken}`);

  beforeAll(async () => {
    process.env.TENANT_BASE_DOMAIN = BASE_DOMAIN;
    process.env.UPLOAD_DIR = 'uploads-test';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix(API_PREFIX);
    await app.init();
    prisma = app.get(PrismaService);

    const plan = await prisma.client.plan.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    const tenant = await prisma.client.tenant.create({
      data: { code: tenantCode, name: tenantName, planId: plan.id, status: 'ACTIVE' },
    });
    tenantId = tenant.id;
    const other = await prisma.client.tenant.create({
      data: {
        code: otherTenantCode,
        name: `it-brand-other-${stamp}`,
        planId: plan.id,
        status: 'ACTIVE',
        subdomain: otherSubdomain,
      },
    });
    otherTenantId = other.id;

    await prisma.client.platformUser.create({
      data: {
        username: platformUsername,
        passwordHash: await hash(PASSWORD),
        role: 'PLATFORM_ADMIN',
      },
    });
    const login = await http().post(`/${API_PREFIX}/ops/auth/login`).send({
      username: platformUsername,
      password: PASSWORD,
      rememberMe: false,
    });
    expect(login.status).toBe(200);
    platformToken = login.body.accessToken as string;
  });

  afterAll(async () => {
    await prisma.client.tenantBranding.deleteMany({
      where: { tenantId: { in: [tenantId, otherTenantId] } },
    });
    await prisma.client.tenant.deleteMany({ where: { id: { in: [tenantId, otherTenantId] } } });
    await prisma.client.platformEventLog.deleteMany({
      where: { actorUsername: platformUsername },
    });
    await prisma.client.platformRefreshToken
      .deleteMany({ where: { platformUser: { username: platformUsername } } })
      .catch(() => undefined);
    await prisma.client.platformUser.deleteMany({ where: { username: platformUsername } });
    await app.close();
    await rm(resolve('uploads-test'), { recursive: true, force: true });
  });

  it('未配置品牌时按租户名称与默认值回退', async () => {
    const res = await ops(http().get(`/${API_PREFIX}/ops/tenants/${tenantId}/branding`));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      subdomain: null,
      displayName: tenantName,
      logoPath: null,
      loginTitle: '登录',
      loginSubtitle: tenantName,
      rightPanelMode: 'neutral',
      rightPanelImagePath: null,
      featureBullets: [],
      footerText: '',
      supportPhone: '',
      supportEmail: '',
      browserTitle: tenantName,
      showJoinEntry: false,
      themePalette: 'forest',
    });
  });

  it('子域前缀校验：格式、保留词、唯一性', async () => {
    const tooShort = await ops(
      http().get(`/${API_PREFIX}/ops/tenant-subdomains/check`).query({ subdomain: 'ab' }),
    );
    expect(tooShort.status).toBe(200);
    expect(tooShort.body.available).toBe(false);

    const reserved = await ops(
      http().get(`/${API_PREFIX}/ops/tenant-subdomains/check`).query({ subdomain: 'www' }),
    );
    expect(reserved.body.available).toBe(false);
    expect(reserved.body.reason).toContain('保留');

    const available = await ops(
      http().get(`/${API_PREFIX}/ops/tenant-subdomains/check`).query({ subdomain }),
    );
    expect(available.body).toEqual({ subdomain, available: true });

    const taken = await ops(
      http().get(`/${API_PREFIX}/ops/tenant-subdomains/check`).query({ subdomain: otherSubdomain }),
    );
    expect(taken.body.available).toBe(false);
    expect(taken.body.reason).toContain('占用');
  });

  it('保存品牌与子域后回读一致，子域落到 tenants 表', async () => {
    const saved = await ops(http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/branding`)).send({
      subdomain,
      displayName: '品牌显示名',
      logoPath: '/uploads/tenant-branding/demo/logo.png',
      loginTitle: '欢迎登录',
      loginSubtitle: '内部系统',
      rightPanelMode: 'image',
      rightPanelImagePath: '/uploads/tenant-branding/demo/panel.jpg',
      featureBullets: ['说明一', '说明二', '说明三'],
      footerText: '© 2026 品牌显示名',
      supportPhone: '400-000-0000',
      supportEmail: 'support@example.com',
      browserTitle: '品牌浏览器标题',
      showJoinEntry: true,
      themePalette: 'ocean',
    });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      subdomain,
      displayName: '品牌显示名',
      logoPath: '/uploads/tenant-branding/demo/logo.png',
      loginTitle: '欢迎登录',
      loginSubtitle: '内部系统',
      rightPanelMode: 'image',
      rightPanelImagePath: '/uploads/tenant-branding/demo/panel.jpg',
      featureBullets: ['说明一', '说明二', '说明三'],
      footerText: '© 2026 品牌显示名',
      supportPhone: '400-000-0000',
      supportEmail: 'support@example.com',
      browserTitle: '品牌浏览器标题',
      showJoinEntry: true,
      themePalette: 'ocean',
    });

    const reread = await ops(http().get(`/${API_PREFIX}/ops/tenants/${tenantId}/branding`));
    expect(reread.status).toBe(200);
    expect(reread.body).toEqual(saved.body);

    const tenant = await prisma.client.tenant.findUnique({ where: { id: tenantId } });
    expect(tenant?.subdomain).toBe(subdomain);
  });

  it('子域前缀重复、非法格式与已设置后锁定被拒绝', async () => {
    const plan = await prisma.client.plan.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    const fresh = await prisma.client.tenant.create({
      data: {
        code: `TN-7${String((stamp + 2) % 10000).padStart(4, '0')}`,
        name: `it-brand-fresh-${stamp}`,
        planId: plan.id,
        status: 'ACTIVE',
      },
    });

    const duplicate = await ops(
      http().put(`/${API_PREFIX}/ops/tenants/${fresh.id}/branding`),
    ).send({ subdomain: otherSubdomain });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe('SUBDOMAIN_TAKEN');

    const invalid = await ops(
      http().put(`/${API_PREFIX}/ops/tenants/${fresh.id}/branding`),
    ).send({ subdomain: 'Bad_Prefix' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe('SUBDOMAIN_INVALID');

    // 已设置子域的租户不可改前缀或清空（R-租户-006）
    const locked = await ops(
      http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/branding`),
    ).send({ subdomain: `next${String(stamp).slice(-6)}` });
    expect(locked.status).toBe(400);
    expect(locked.body.code).toBe('SUBDOMAIN_LOCKED');
  });

  it('公开接口按 Host 返回品牌，且不泄露内部字段', async () => {
    const res = await http()
      .get(`/${API_PREFIX}/public/tenant-branding`)
      .set('Host', `${subdomain}.${BASE_DOMAIN}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      subdomain,
      displayName: '品牌显示名',
      logoUrl: '/uploads/tenant-branding/demo/logo.png',
      loginTitle: '欢迎登录',
      rightPanelMode: 'image',
      rightPanelImageUrl: '/uploads/tenant-branding/demo/panel.jpg',
      featureBullets: ['说明一', '说明二', '说明三'],
      browserTitle: '品牌浏览器标题',
      showJoinEntry: true,
      themePalette: 'ocean',
    });
    // 只含公开展示字段
    expect(Object.keys(res.body).sort()).toEqual(
      [
        'subdomain',
        'displayName',
        'logoUrl',
        'loginTitle',
        'loginSubtitle',
        'rightPanelMode',
        'rightPanelImageUrl',
        'featureBullets',
        'footerText',
        'supportPhone',
        'supportEmail',
        'browserTitle',
        'showJoinEntry',
        'themePalette',
      ].sort(),
    );
    expect(JSON.stringify(res.body)).not.toContain(tenantCode);
  });

  it('基域为空时公开接口 404；未知子域与停用租户同样 404', async () => {
    const saved = process.env.TENANT_BASE_DOMAIN;
    process.env.TENANT_BASE_DOMAIN = '';
    try {
      const closed = await http()
        .get(`/${API_PREFIX}/public/tenant-branding`)
        .set('Host', `${subdomain}.${BASE_DOMAIN}`);
      expect(closed.status).toBe(404);
    } finally {
      process.env.TENANT_BASE_DOMAIN = saved;
    }

    const unknown = await http()
      .get(`/${API_PREFIX}/public/tenant-branding`)
      .set('Host', `nope.${BASE_DOMAIN}`);
    expect(unknown.status).toBe(404);

    await prisma.client.tenant.update({ where: { id: tenantId }, data: { status: 'SUSPENDED' } });
    try {
      const suspended = await http()
        .get(`/${API_PREFIX}/public/tenant-branding`)
        .set('Host', `${subdomain}.${BASE_DOMAIN}`);
      expect(suspended.status).toBe(404);
    } finally {
      await prisma.client.tenant.update({ where: { id: tenantId }, data: { status: 'ACTIVE' } });
    }
  });

  it('上传品牌图片：校验类型、尺寸与比例并重新编码落盘', async () => {
    const squareLogo = await sharp({
      create: { width: 512, height: 512, channels: 3, background: { r: 0, g: 120, b: 80 } },
    })
      .png()
      .toBuffer();
    const logo = await ops(
      http()
        .post(`/${API_PREFIX}/ops/tenants/${tenantId}/branding/assets`)
        .field('kind', 'logo')
        .attach('file', squareLogo, { filename: 'logo.png', contentType: 'image/png' }),
    );
    expect(logo.status).toBe(201);
    expect(logo.body.path).toMatch(
      new RegExp(`^/uploads/tenant-branding/${tenantId}/.+\\.png$`),
    );

    const wideLogo = await sharp({
      create: { width: 512, height: 256, channels: 3, background: { r: 0, g: 0, b: 0 } },
    })
      .png()
      .toBuffer();
    const notSquare = await ops(
      http()
        .post(`/${API_PREFIX}/ops/tenants/${tenantId}/branding/assets`)
        .field('kind', 'logo')
        .attach('file', wideLogo, { filename: 'wide.png', contentType: 'image/png' }),
    );
    expect(notSquare.status).toBe(400);
    expect(notSquare.body.code).toBe('ASSET_ASPECT_INVALID');

    const invalid = await ops(
      http()
        .post(`/${API_PREFIX}/ops/tenants/${tenantId}/branding/assets`)
        .field('kind', 'logo')
        .attach('file', Buffer.from('not-an-image'), {
          filename: 'logo.png',
          contentType: 'image/png',
        }),
    );
    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe('ASSET_TYPE_INVALID');

    const tooLarge = Buffer.concat([squareLogo, Buffer.alloc(256 * 1024)]);
    const oversized = await ops(
      http()
        .post(`/${API_PREFIX}/ops/tenants/${tenantId}/branding/assets`)
        .field('kind', 'logo')
        .attach('file', tooLarge, { filename: 'big.png', contentType: 'image/png' }),
    );
    expect(oversized.status).toBe(400);
    expect(oversized.body.code).toBe('ASSET_TOO_LARGE');

    const panelJpeg = await sharp({
      create: { width: 1600, height: 900, channels: 3, background: { r: 240, g: 240, b: 240 } },
    })
      .jpeg()
      .toBuffer();
    const panel = await ops(
      http()
        .post(`/${API_PREFIX}/ops/tenants/${tenantId}/branding/assets`)
        .field('kind', 'right-panel')
        .attach('file', panelJpeg, { filename: 'panel.jpg', contentType: 'image/jpeg' }),
    );
    expect(panel.status).toBe(201);
    expect(panel.body.path).toMatch(
      new RegExp(`^/uploads/tenant-branding/${tenantId}/.+\\.jpg$`),
    );

    const narrowPanel = await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 240, g: 240, b: 240 } },
    })
      .png()
      .toBuffer();
    const tooNarrow = await ops(
      http()
        .post(`/${API_PREFIX}/ops/tenants/${tenantId}/branding/assets`)
        .field('kind', 'right-panel')
        .attach('file', narrowPanel, { filename: 'narrow.png', contentType: 'image/png' }),
    );
    expect(tooNarrow.status).toBe(400);
    expect(tooNarrow.body.code).toBe('ASSET_WIDTH_TOO_SMALL');

    const oddRatio = await sharp({
      create: { width: 1600, height: 1000, channels: 3, background: { r: 240, g: 240, b: 240 } },
    })
      .png()
      .toBuffer();
    const badRatio = await ops(
      http()
        .post(`/${API_PREFIX}/ops/tenants/${tenantId}/branding/assets`)
        .field('kind', 'right-panel')
        .attach('file', oddRatio, { filename: 'odd.png', contentType: 'image/png' }),
    );
    expect(badRatio.status).toBe(400);
    expect(badRatio.body.code).toBe('ASSET_ASPECT_INVALID');
  });

  it('主站保留前缀不按租户子域解析；未知子域返回中性提示所需状态', async () => {
    const reserved = await http()
      .get(`/${API_PREFIX}/public/tenant-host`)
      .set('Host', `www.${BASE_DOMAIN}`);
    expect(reserved.status).toBe(200);
    const mainSiteUrl = process.env.TENANT_PUBLIC_BASE_URL
      ? new URL(process.env.TENANT_PUBLIC_BASE_URL).origin
      : `https://${BASE_DOMAIN}`;
    expect(reserved.body).toEqual({ isTenantHost: false, tenantActive: false, mainSiteUrl });

    const active = await http()
      .get(`/${API_PREFIX}/public/tenant-host`)
      .set('Host', `${subdomain}.${BASE_DOMAIN}`);
    expect(active.body).toEqual({ isTenantHost: true, tenantActive: true, mainSiteUrl });

    const unknown = await http()
      .get(`/${API_PREFIX}/public/tenant-host`)
      .set('Host', `nope.${BASE_DOMAIN}`);
    expect(unknown.body).toEqual({ isTenantHost: true, tenantActive: false, mainSiteUrl });
  });

  it('主题色：非法 key 被拒，保存后公开接口即时生效（缓存失效）', async () => {
    const invalid = await ops(http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/branding`)).send({
      subdomain,
      themePalette: 'neon',
    });
    expect(invalid.status).toBe(400);

    const saved = await ops(http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/branding`)).send({
      subdomain,
      themePalette: 'orange',
    });
    expect(saved.status).toBe(200);
    expect(saved.body.themePalette).toBe('orange');

    const published = await http()
      .get(`/${API_PREFIX}/public/tenant-branding`)
      .set('Host', `${subdomain}.${BASE_DOMAIN}`);
    expect(published.status).toBe(200);
    expect(published.body.themePalette).toBe('orange');

    const reset = await ops(http().put(`/${API_PREFIX}/ops/tenants/${tenantId}/branding`)).send({
      subdomain,
      themePalette: 'forest',
    });
    expect(reset.body.themePalette).toBe('forest');
  });
});
