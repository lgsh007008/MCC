import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { hash } from '@node-rs/argon2';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SYSTEM_ROLE_ID } from '@mcc/shared';
import { AppModule } from '../src/app.module.js';
import { API_PREFIX } from '../src/common/api-prefix.js';
import { PrismaService } from '../src/common/prisma.service.js';
import { scopedClient, TEST_TENANT_ID, testPhone } from './helpers.js';

// 团标领域集成（design/团标.md §12）：选题批准生成项目、阶段门禁、意见处理、负责人数据规则与看板口径。

describe('团标领域（契约/集成）', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let db: PrismaService['client'];
  let adminToken: string;
  let otherToken: string;
  let viewerToken: string;
  let allToken: string;
  let adminId: string;

  const suffix = Date.now();
  const adminUsername = `it-gs-admin-${suffix}`;
  const otherUsername = `it-gs-other-${suffix}`;
  const password = 'Secret#12345';
  const namePrefix = `it-gs-${suffix}`;

  let associationId = '';
  let memberId = '';
  let projectId = '';
  let topicId = '';
  let opinionId = '';

  const http = () => request(app.getHttpServer());
  const auth = (req: request.Test, token = adminToken): request.Test =>
    req.set('Authorization', `Bearer ${token}`);

  // 导出为 xlsx：未知二进制类型 supertest 不会自动解析，显式收集 Buffer 后用 ExcelJS 读行。
  const exportProjectRows = async (token: string): Promise<string[][]> => {
    const res = await auth(
      http().get(`/${API_PREFIX}/group-standard/projects/export?range=all`),
      token,
    )
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    const workbook = new ExcelJS.Workbook();
    const body = Buffer.from(res.body as Uint8Array);
    await workbook.xlsx.load(body as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const sheet = workbook.worksheets[0]!;
    const rows: string[][] = [];
    sheet.eachRow((row) => {
      const values = Array.isArray(row.values) ? row.values.slice(1) : [];
      rows.push(values.map((value) => String(value ?? '')));
    });
    return rows;
  };

  // 项目编辑为全字段提交：默认带当前基础值，用例只覆盖关注字段。
  const projectUpdateBody = (overrides: Record<string, unknown> = {}) => ({
    name: `${namePrefix}-标准`,
    dimension: 'agent_evaluation',
    associationId,
    standardCode: null,
    stage: 'topic_planning',
    ownerId: adminId,
    filingDate: null,
    opinionDeadline: null,
    publishDate: null,
    summary: '',
    memberIds: [] as string[],
    ...overrides,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix(API_PREFIX);
    await app.init();
    prisma = app.get(PrismaService);
    db = scopedClient(prisma.client);

    const admin = await db.user.create({
      data: {
        tenantId: TEST_TENANT_ID,
        username: adminUsername,
        phone: testPhone(adminUsername),
        passwordHash: await hash(password),
        role: 'ADMIN',
        roleId: SYSTEM_ROLE_ID,
      },
    });
    adminId = admin.id;
    const adminLogin = await http()
      .post(`/${API_PREFIX}/auth/login`)
      .send({ phone: testPhone(adminUsername), password, rememberMe: false });
    adminToken = adminLogin.body.accessToken as string;

    // 非负责人：有项目查看 / 维护 scope，但不是项目负责人，写操作应 403。
    const role = await db.role.create({
      data: {
        tenantId: TEST_TENANT_ID,
        code: `GS_OTHER_${suffix}`.slice(0, 40),
        name: '团标项目维护（测试）',
        description: '集成测试角色',
      },
    });
    await db.rolePermission.create({
      data: {
        tenantId: TEST_TENANT_ID,
        roleId: role.id,
        scope: 'group_standard:project:view',
      },
    });
    await db.rolePermission.create({
      data: {
        tenantId: TEST_TENANT_ID,
        roleId: role.id,
        scope: 'group_standard:project:manage',
      },
    });
    await db.rolePermission.create({
      data: {
        tenantId: TEST_TENANT_ID,
        roleId: role.id,
        scope: 'group_standard:document:delete',
      },
    });
    await db.user.create({
      data: {
        tenantId: TEST_TENANT_ID,
        username: otherUsername,
        phone: testPhone(otherUsername),
        passwordHash: await hash(password),
        role: 'WORKER',
        roleId: role.id,
      },
    });
    const otherLogin = await http()
      .post(`/${API_PREFIX}/auth/login`)
      .send({ phone: testPhone(otherUsername), password, rememberMe: false });
    otherToken = otherLogin.body.accessToken as string;

    // 查看 = 仅本人（未配置走默认值）：列表看不到他人项目，详情 404；导出跟随查看范围。
    const viewerUsername = `it-gs-viewer-${suffix}`;
    const viewerRole = await db.role.create({
      data: {
        tenantId: TEST_TENANT_ID,
        code: `GS_OTHER_VIEW_${suffix}`.slice(0, 40),
        name: '团标查看（测试）',
        description: '数据范围集成测试角色',
      },
    });
    await db.rolePermission.createMany({
      data: ['group_standard:project:view', 'group_standard:project:export'].map((scope) => ({
        tenantId: TEST_TENANT_ID,
        roleId: viewerRole.id,
        scope,
      })),
    });
    // 查看从默认 ALL 显式收窄为 SELF；导出默认 INHERIT 跟随查看。
    await db.roleDataScope.create({
      data: {
        tenantId: TEST_TENANT_ID,
        roleId: viewerRole.id,
        scope: 'group_standard:project:view',
        scopeType: 'SELF',
      },
    });
    await db.user.create({
      data: {
        tenantId: TEST_TENANT_ID,
        username: viewerUsername,
        phone: testPhone(viewerUsername),
        passwordHash: await hash(password),
        role: 'WORKER',
        roleId: viewerRole.id,
      },
    });
    const viewerLogin = await http()
      .post(`/${API_PREFIX}/auth/login`)
      .send({ phone: testPhone(viewerUsername), password, rememberMe: false });
    viewerToken = viewerLogin.body.accessToken as string;

    // 维护 = 全部（显式配置）：非负责人也可编辑，验证「配置结果」而非写死规则。
    const allUsername = `it-gs-all-${suffix}`;
    const allRole = await db.role.create({
      data: {
        tenantId: TEST_TENANT_ID,
        code: `GS_OTHER_ALL_${suffix}`.slice(0, 40),
        name: '团标管理（测试）',
        description: '数据范围集成测试角色',
      },
    });
    await db.rolePermission.createMany({
      data: ['group_standard:project:view', 'group_standard:project:manage'].map((scope) => ({
        tenantId: TEST_TENANT_ID,
        roleId: allRole.id,
        scope,
      })),
    });
    await db.roleDataScope.create({
      data: {
        tenantId: TEST_TENANT_ID,
        roleId: allRole.id,
        scope: 'group_standard:project:manage',
        scopeType: 'ALL',
      },
    });
    await db.user.create({
      data: {
        tenantId: TEST_TENANT_ID,
        username: allUsername,
        phone: testPhone(allUsername),
        passwordHash: await hash(password),
        role: 'WORKER',
        roleId: allRole.id,
      },
    });
    const allLogin = await http()
      .post(`/${API_PREFIX}/auth/login`)
      .send({ phone: testPhone(allUsername), password, rememberMe: false });
    allToken = allLogin.body.accessToken as string;
  });

  afterAll(async () => {
    await db.groupStandardOpinion.deleteMany({});
    await db.groupStandardProjectMember.deleteMany({});
    await db.groupStandardDocument.deleteMany({});
    await db.groupStandardProject.deleteMany({});
    await db.groupStandardTopic.deleteMany({});
    await db.groupStandardMember.deleteMany({});
    await db.groupStandardAssociation.deleteMany({});
    await db.eventLog.deleteMany({ where: { actorUsername: adminUsername } });
    await db.user.deleteMany({ where: { username: { startsWith: 'it-gs-' } } });
    await db.role.deleteMany({ where: { code: { startsWith: 'GS_OTHER_' } } });
    await app.close();
  });

  it('归口协会：新增生成 AS 编号，名称唯一', async () => {
    const created = await auth(http().post(`/${API_PREFIX}/group-standard/associations`)).send({
      associationCode: 'HLW',
      name: `${namePrefix}-协会`,
      shortName: '互联',
    });
    expect(created.status).toBe(201);
    expect(created.body.code).toMatch(/^AS-\d{3,}$/);
    expect(created.body.status).toBe('active');
    associationId = created.body.id as string;

    const duplicate = await auth(http().post(`/${API_PREFIX}/group-standard/associations`)).send({
      name: `${namePrefix}-协会`,
    });
    expect(duplicate.status).toBe(409);
  });

  it('选题批准：生成项目并移出规划池，负责人 = 跟进人', async () => {
    const created = await auth(http().post(`/${API_PREFIX}/group-standard/topics`)).send({
      name: `${namePrefix}-标准`,
      dimension: 'agent_evaluation',
      summary: '主要内容',
      recommendation: '推荐原因',
      priority: 'p1',
      proposedAssociationId: associationId,
      status: 'pending_review',
      reviewNote: '',
      ownerId: adminId,
      expectedStartDate: '2026-06-01',
    });
    expect(created.status).toBe(201);
    expect(created.body.code).toMatch(/^TP-\d{4}-\d{3,}$/);
    topicId = created.body.id as string;

    const approved = await auth(http().post(`/${API_PREFIX}/group-standard/topics/${topicId}/approve`));
    expect(approved.status).toBe(200);
    expect(approved.body.stage).toBe('topic_planning');
    expect(approved.body.ownerId).toBe(adminId);
    expect(approved.body.associationId).toBe(associationId);
    projectId = approved.body.id as string;

    const topics = await auth(http().get(`/${API_PREFIX}/group-standard/topics`));
    const approvedTopic = topics.body.items.find((item: { id: string }) => item.id === topicId);
    expect(approvedTopic?.status).toBe('converted');
  });

  it('项目编辑：同一入口可修改题目、维度、阶段与负责人，阶段不再有门禁', async () => {
    const renamed = await auth(
      http().put(`/${API_PREFIX}/group-standard/projects/${projectId}`),
    ).send(
      projectUpdateBody({
        name: `${namePrefix}-标准（修订）`,
        dimension: 'ethics_governance',
        stage: 'direct_invitation',
      }),
    );
    expect(renamed.status).toBe(200);
    expect(renamed.body.name).toBe(`${namePrefix}-标准（修订）`);
    expect(renamed.body.dimension).toBe('ethics_governance');
    expect(renamed.body.stage).toBe('direct_invitation');

    const drafting = await auth(
      http().put(`/${API_PREFIX}/group-standard/projects/${projectId}`),
    ).send(
      projectUpdateBody({
        name: `${namePrefix}-标准（修订）`,
        dimension: 'ethics_governance',
        stage: 'drafting',
      }),
    );
    expect(drafting.status).toBe(200);
    expect(drafting.body.stage).toBe('drafting');

    const member = await auth(http().post(`/${API_PREFIX}/group-standard/members`)).send({
      name: `${namePrefix}-单位`,
      type: 'law_firm',
      contact: '张三',
      phone: '13800138000',
      sourceChannel: 'direct_invitation',
      intentionStatus: 'confirmed',
      projectIds: [],
    });
    expect(member.status).toBe(201);
    memberId = member.body.id as string;

    const collecting = await auth(
      http().put(`/${API_PREFIX}/group-standard/projects/${projectId}`),
    ).send(
      projectUpdateBody({
        name: `${namePrefix}-标准（修订）`,
        dimension: 'ethics_governance',
        stage: 'opinion_collection',
        opinionDeadline: '2026-09-30',
        memberIds: [memberId],
      }),
    );
    expect(collecting.status).toBe(200);
    expect(collecting.body.stage).toBe('opinion_collection');
    expect(collecting.body.memberCount).toBe(1);
  });

  it('意见：处理后阶段可自由调整到任意枚举', async () => {
    const created = await auth(http().post(`/${API_PREFIX}/group-standard/opinions`)).send({
      projectId,
      memberId,
      contactName: '张三',
      contactPhone: '13800138000',
      clauseNo: '5.2.1',
      currentText: '现稿内容',
      suggestion: '修改建议',
      reason: '理由依据',
      submittedAt: '2026-08-01',
    });
    expect(created.status).toBe(201);
    expect(created.body.code).toMatch(/^OP-\d{3,}$/);
    opinionId = created.body.id as string;

    const handled = await auth(
      http().patch(`/${API_PREFIX}/group-standard/opinions/${opinionId}/handle`),
    ).send({ status: 'accepted', responseNote: '采纳' });
    expect(handled.status).toBe(200);
    expect(handled.body.status).toBe('accepted');

    const review = await auth(
      http().put(`/${API_PREFIX}/group-standard/projects/${projectId}`),
    ).send(
      projectUpdateBody({
        name: `${namePrefix}-标准（修订）`,
        dimension: 'ethics_governance',
        stage: 'submission_review',
        opinionDeadline: '2026-09-30',
        memberIds: [memberId],
      }),
    );
    expect(review.status).toBe(200);
    expect(review.body.stage).toBe('submission_review');

    const published = await auth(
      http().put(`/${API_PREFIX}/group-standard/projects/${projectId}`),
    ).send(
      projectUpdateBody({
        name: `${namePrefix}-标准（修订）`,
        dimension: 'ethics_governance',
        stage: 'published',
        standardCode: 'T/HLW 001—2026',
        opinionDeadline: '2026-09-30',
        publishDate: '2026-12-01',
        memberIds: [memberId],
      }),
    );
    expect(published.status).toBe(200);
    expect(published.body.stage).toBe('published');
  });

  it('数据规则：非项目负责人即使有 manage scope 也不能修改，系统 ADMIN 例外', async () => {
    const detail = await auth(http().get(`/${API_PREFIX}/group-standard/projects/${projectId}`), otherToken);
    expect(detail.status).toBe(200);

    const forbidden = await auth(http().put(`/${API_PREFIX}/group-standard/projects/${projectId}`), otherToken).send(
      projectUpdateBody({
        stage: 'published',
        standardCode: 'T/HLW 002—2026',
        memberIds: [],
      }),
    );
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe('DATA_SCOPE_FORBIDDEN');
  });

  it('数据范围：查看=仅本人时列表过滤、详情越权返回 404', async () => {
    const list = await auth(http().get(`/${API_PREFIX}/group-standard/projects`), viewerToken);
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(0);

    const detail = await auth(
      http().get(`/${API_PREFIX}/group-standard/projects/${projectId}`),
      viewerToken,
    );
    expect(detail.status).toBe(404);
  });

  it('数据范围：维护=全部时非负责人也可编辑（配置结果）', async () => {
    const updated = await auth(
      http().put(`/${API_PREFIX}/group-standard/projects/${projectId}`),
      allToken,
    ).send(
      projectUpdateBody({
        stage: 'published',
        standardCode: 'T/HLW 002—2026',
        memberIds: [memberId],
      }),
    );
    expect(updated.status).toBe(200);
    expect(updated.body.ownerId).toBe(adminId);
  });

  it('附件上传：中文文件名不乱码；删除按上传人数据范围', async () => {
    const uploaded = await auth(
      http().post(`/${API_PREFIX}/group-standard/projects/${projectId}/documents`),
    )
      .field('category', 'project_material')
      .attach('file', Buffer.from('%PDF-1.4\n%%EOF'), {
        filename: '评审材料.pdf',
        contentType: 'application/pdf',
      });
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.fileName).toBe('评审材料.pdf');

    // 非上传人即使有 document:delete 功能权限，也受「仅本人」数据范围限制。
    const forbidden = await auth(
      http().delete(`/${API_PREFIX}/group-standard/documents/${uploaded.body.id}`),
      otherToken,
    );
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.code).toBe('DATA_SCOPE_FORBIDDEN');

    // 项目查看范围仅本人 → 附件下载按项目过滤，越权 404。
    const hidden = await auth(
      http().get(`/${API_PREFIX}/group-standard/documents/${uploaded.body.id}/download`),
      viewerToken,
    );
    expect(hidden.status).toBe(404);

    const removed = await auth(
      http().delete(`/${API_PREFIX}/group-standard/documents/${uploaded.body.id}`),
    );
    expect(removed.status).toBe(204);
  });

  it('数据范围：导出「全部」仅包含当前范围', async () => {
    const adminRows = await exportProjectRows(adminToken);
    expect(adminRows.length).toBe(2); // 表头 + 1 个项目
    const viewerRows = await exportProjectRows(viewerToken);
    expect(viewerRows.length).toBe(1); // 仅表头：范围外无数据
  });

  it('看板：已发布 / 已立项 / 储备选题 / 参编单位数按当前阶段聚合', async () => {
    const res = await auth(http().get(`/${API_PREFIX}/group-standard/dashboard`));
    expect(res.status).toBe(200);
    expect(res.body.metrics.published).toBe(1);
    expect(res.body.metrics.established).toBe(1);
    expect(res.body.metrics.memberCount).toBe(1);
    const published = res.body.stageDistribution.find((item: { stage: string }) => item.stage === 'published');
    expect(published?.count).toBe(1);
  });
});
