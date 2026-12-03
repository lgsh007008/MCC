import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { Prisma } from '@mcc/db';
import {
  GROUP_STANDARD_DIMENSION_LABELS,
  GROUP_STANDARD_STAGE_LABELS,
  GROUP_STANDARD_STAGE_ORDER,
  GROUP_STANDARD_MEMBER_TYPE_LABELS,
  calcGroupStandardContribution,
  formatGroupStandardContribution,
  suggestGroupStandardCode,
  type GroupStandardAssociationInput,
  type GroupStandardAssociationListQuery,
  type GroupStandardAssociationStatusInput,
  type GroupStandardMemberInput,
  type GroupStandardMemberListQuery,
  type GroupStandardOpinionHandleInput,
  type GroupStandardOpinionInput,
  type GroupStandardOpinionListQuery,
  type GroupStandardOpinionUpdateInput,
  type GroupStandardProjectListQuery,
  type GroupStandardProjectUpdateInput,
  type GroupStandardStandardCodeQuery,
  type GroupStandardTopicInput,
  type GroupStandardTopicListQuery,
  type GroupStandardTopicUpdateInput,
  type Scope,
} from '@mcc/shared';
import { AuthService, assertRowInDataScope, dataScopeOwnerIds } from '../auth/index.js';
import { problem } from '../../common/http-problem.js';
import { PrismaService } from '../../common/prisma.service.js';
import { currentTenantId } from '../../common/prisma-tenant.extension.js';
import type { AuthUser } from '../../common/decorators/current-user.decorator.js';
import type {
  GroupStandardAssociationDto,
  GroupStandardAssociationListDto,
  GroupStandardDashboardDto,
  GroupStandardDocumentDto,
  GroupStandardMemberDto,
  GroupStandardMemberListDto,
  GroupStandardMemberStatsDto,
  GroupStandardOpinionDto,
  GroupStandardOpinionListDto,
  GroupStandardProjectDto,
  GroupStandardProjectListDto,
  GroupStandardProjectMemberDto,
  GroupStandardStandardCodeSuggestionDto,
  GroupStandardTopicDto,
  GroupStandardTopicListDto,
  GroupStandardTopicStatsDto,
  GroupStandardImportResultDto,
} from './dto/group-standard.dto.js';

// 上传文件的最小结构（FileInterceptor 产物），避免业务层依赖 Express 全局类型。
export interface UploadedFileLike {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const CODE_RETRY_LIMIT = 3;
const ESTABLISHED_STAGES = new Set([
  'PUBLIC_INVITATION',
  'OPINION_COLLECTION',
  'SUBMISSION_REVIEW',
  'PUBLISHED',
]);

const isoDate = (value: Date | null | undefined): string | null =>
  value ? value.toISOString().slice(0, 10) : null;
const isoDateTime = (value: Date): string => value.toISOString();
const parseDate = (value: string | null | undefined): Date | null =>
  value ? new Date(`${value}T00:00:00.000Z`) : null;
const lower = (value: string): string => value.toLowerCase();
const dbEnum = (value: string): never => value.toUpperCase() as never;
const roundPct = (count: number, total: number): number =>
  total === 0 ? 0 : Math.round((count / total) * 1000) / 10;
const currentYear = (): number =>
  Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric' }).format(new Date()));

const projectListInclude = {
  association: { select: { id: true, name: true, status: true } },
  members: { where: { deletedAt: null }, select: { id: true } },
} satisfies Prisma.GroupStandardProjectInclude;

const projectDetailInclude = {
  association: { select: { id: true, name: true, status: true } },
  members: {
    where: { deletedAt: null },
    include: {
      member: {
        select: { id: true, name: true, type: true, intentionStatus: true },
      },
    },
  },
  documents: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' as const },
  },
} satisfies Prisma.GroupStandardProjectInclude;

const topicInclude = {
  proposedAssociation: { select: { id: true, name: true, status: true } },
} satisfies Prisma.GroupStandardTopicInclude;

const opinionInclude = {
  project: { select: { id: true, name: true, association: { select: { name: true } } } },
} satisfies Prisma.GroupStandardOpinionInclude;

type ProjectListRow = Prisma.GroupStandardProjectGetPayload<{ include: typeof projectListInclude }>;
type ProjectDetailRow = Prisma.GroupStandardProjectGetPayload<{ include: typeof projectDetailInclude }>;
type TopicRow = Prisma.GroupStandardTopicGetPayload<{ include: typeof topicInclude }>;
type OpinionRow = Prisma.GroupStandardOpinionGetPayload<{ include: typeof opinionInclude }>;

const toProjectMemberDto = (row: ProjectDetailRow['members'][number]): GroupStandardProjectMemberDto => ({
  id: row.member.id,
  name: row.member.name,
  type: lower(row.member.type),
  intentionStatus: lower(row.member.intentionStatus),
});

const toDocumentDto = (row: ProjectDetailRow['documents'][number]): GroupStandardDocumentDto => ({
  id: row.id,
  category: lower(row.category),
  fileName: row.fileName,
  fileSize: row.fileSize,
  mimeType: row.mimeType,
  uploadedById: row.uploadedById,
  uploadedByName: row.uploadedByName,
  createdAt: isoDateTime(row.createdAt),
});

const toProjectDto = (
  row: ProjectDetailRow,
  opinionCount: number,
): GroupStandardProjectDto => ({
  id: row.id,
  code: row.code,
  name: row.name,
  dimension: lower(row.dimension),
  associationId: row.associationId,
  associationName: row.association?.name ?? null,
  associationStatus: row.association ? lower(row.association.status) : null,
  standardCode: row.standardCode,
  ownerId: row.ownerId,
  ownerName: row.ownerName,
  stage: lower(row.stage),
  stageChangedAt: isoDateTime(row.stageChangedAt),
  filingDate: isoDate(row.filingDate),
  opinionDeadline: isoDate(row.opinionDeadline),
  publishDate: isoDate(row.publishDate),
  summary: row.summary,
  sourceTopicId: row.sourceTopicId,
  memberCount: row.members.length,
  members: row.members.map(toProjectMemberDto),
  documents: row.documents.map(toDocumentDto),
  opinionCount,
  createdAt: isoDateTime(row.createdAt),
  updatedAt: isoDateTime(row.updatedAt),
});

const toProjectListDto = (row: ProjectListRow): GroupStandardProjectDto => ({
  id: row.id,
  code: row.code,
  name: row.name,
  dimension: lower(row.dimension),
  associationId: row.associationId,
  associationName: row.association?.name ?? null,
  associationStatus: row.association ? lower(row.association.status) : null,
  standardCode: row.standardCode,
  ownerId: row.ownerId,
  ownerName: row.ownerName,
  stage: lower(row.stage),
  stageChangedAt: isoDateTime(row.stageChangedAt),
  filingDate: isoDate(row.filingDate),
  opinionDeadline: isoDate(row.opinionDeadline),
  publishDate: isoDate(row.publishDate),
  summary: row.summary,
  sourceTopicId: row.sourceTopicId,
  memberCount: row.members.length,
  members: [],
  documents: [],
  opinionCount: 0,
  createdAt: isoDateTime(row.createdAt),
  updatedAt: isoDateTime(row.updatedAt),
});

const toTopicDto = (row: TopicRow): GroupStandardTopicDto => ({
  id: row.id,
  code: row.code,
  name: row.name,
  dimension: lower(row.dimension),
  summary: row.summary,
  recommendation: row.recommendation,
  priority: lower(row.priority),
  status: lower(row.status),
  reviewNote: row.reviewNote,
  ownerId: row.ownerId,
  ownerName: row.ownerName,
  proposedAssociationId: row.proposedAssociationId,
  proposedAssociationName: row.proposedAssociation?.name ?? null,
  proposedAssociationStatus: row.proposedAssociation
    ? lower(row.proposedAssociation.status)
    : null,
  expectedStartDate: isoDate(row.expectedStartDate),
  createdAt: isoDateTime(row.createdAt),
  updatedAt: isoDateTime(row.updatedAt),
});

const toOpinionDto = (row: OpinionRow): GroupStandardOpinionDto => ({
  id: row.id,
  code: row.code,
  projectId: row.projectId,
  projectName: row.project.name,
  associationName: row.project.association?.name ?? null,
  memberId: row.memberId,
  memberName: row.memberName,
  contactName: row.contactName,
  contactPhone: row.contactPhone,
  clauseNo: row.clauseNo,
  currentText: row.currentText,
  suggestion: row.suggestion,
  reason: row.reason,
  submittedAt: isoDate(row.submittedAt),
  status: lower(row.status),
  responseNote: row.responseNote,
  createdAt: isoDateTime(row.createdAt),
  updatedAt: isoDateTime(row.updatedAt),
});

@Injectable()
export class GroupStandardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  // ── 编号 ──────────────────────────────────────────────

  private async nextCode(
    tx: Prisma.TransactionClient,
    kind: 'topic' | 'project' | 'member' | 'opinion' | 'association',
    year = currentYear(),
  ): Promise<string> {
    const tenantId = currentTenantId();
    if (kind === 'topic') {
      const [latest] = await tx.$queryRaw<Array<{ max: number | null }>>`
        SELECT MAX(CAST(SUBSTRING("code" FROM 9) AS INTEGER)) AS "max"
        FROM "group_standard_topics"
        WHERE "code" ~ '^TP-[0-9]{4}-[0-9]+$'
          AND SUBSTRING("code" FROM 4 FOR 4) = ${String(year)}
          AND "tenant_id" = ${tenantId}
      `;
      return `TP-${year}-${String(Number(latest?.max ?? 0) + 1).padStart(3, '0')}`;
    }
    const table =
      kind === 'project'
        ? 'group_standard_projects'
        : kind === 'member'
          ? 'group_standard_members'
          : kind === 'opinion'
            ? 'group_standard_opinions'
            : 'group_standard_associations';
    const prefix =
      kind === 'project' ? 'TB-' : kind === 'member' ? 'DW-' : kind === 'opinion' ? 'OP-' : 'AS-';
    const pad = kind === 'project' ? 4 : 3;
    const [latest] = await tx.$queryRawUnsafe<Array<{ max: number | null }>>(
      `SELECT MAX(CAST(SUBSTRING("code" FROM 4) AS INTEGER)) AS "max"
       FROM "${table}"
       WHERE "code" ~ '^${prefix}[0-9]+$' AND "tenant_id" = $1`,
      tenantId,
    );
    return `${prefix}${String(Number(latest?.max ?? 0) + 1).padStart(pad, '0')}`;
  }

  private async withCodeRetry<T>(
    create: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < CODE_RETRY_LIMIT; attempt++) {
      try {
        return await this.prisma.client.$transaction(create);
      } catch (error) {
        if (
          attempt < CODE_RETRY_LIMIT - 1 &&
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          continue;
        }
        throw error;
      }
    }
    throw new Error('unreachable');
  }

  private async resolveOwner(ownerId: string): Promise<string> {
    const options = await this.auth.listUserOptions();
    const owner = options.find((item) => item.id === ownerId);
    if (!owner) {
      throw problem(400, 'OWNER_NOT_FOUND', '跟进人不存在或已停用');
    }
    return owner.name;
  }

  private async assertAssociationSelectable(
    associationId: string | null | undefined,
    currentId: string | null,
  ): Promise<void> {
    if (!associationId || associationId === currentId) return;
    const row = await this.prisma.client.groupStandardAssociation.findFirst({
      where: { id: associationId, deletedAt: null, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!row) {
      throw problem(400, 'ASSOCIATION_UNAVAILABLE', '归口协会不存在或已停用');
    }
  }

  /** 取项目行并按数据范围校验；范围外写操作 403、读详情 404 由调用方控制 */
  private async assertProjectInScope(
    projectId: string,
    user: AuthUser,
    scope: Scope,
  ): Promise<{
    id: string;
    ownerId: string;
    stage: string;
    associationId: string | null;
    standardCode: string | null;
    publishDate: Date | null;
    opinionDeadline: Date | null;
  }> {
    const project = await this.prisma.client.groupStandardProject.findFirst({
      where: { id: projectId, deletedAt: null },
      select: {
        id: true,
        ownerId: true,
        stage: true,
        associationId: true,
        standardCode: true,
        publishDate: true,
        opinionDeadline: true,
      },
    });
    if (!project) throw problem(404, 'NOT_FOUND', '项目不存在');
    assertRowInDataScope(user, scope, project.ownerId);
    return project;
  }

  /** 归属过滤片段：null 表示全部；空数组表示范围外（查询结果为空） */
  private ownerScopeWhere(
    user: AuthUser,
    scope: Scope,
  ): { ownerId?: { in: string[] } } {
    const ids = dataScopeOwnerIds(user, scope);
    return ids === null ? {} : { ownerId: { in: ids } };
  }

  /** 参编单位的归属经由关联项目负责人计算 */
  private memberViewWhere(user: AuthUser): Prisma.GroupStandardMemberWhereInput {
    const ids = dataScopeOwnerIds(user, 'group_standard:member:view');
    if (ids === null) {
      return {};
    }
    return {
      projectLinks: {
        some: {
          deletedAt: null,
          project: { deletedAt: null, ownerId: { in: ids } },
        },
      },
    };
  }

  // ── 看板 ──────────────────────────────────────────────

  async dashboard(user: AuthUser): Promise<GroupStandardDashboardDto> {
    const now = Date.now();
    const recentFrom = new Date(now - 14 * 24 * 60 * 60 * 1000);
    const projectScope = this.ownerScopeWhere(user, 'group_standard:project:view');
    const topicScope = this.ownerScopeWhere(user, 'group_standard:topic:view');
    const opinionScope = this.ownerScopeWhere(user, 'group_standard:opinion:view');
    const memberScope = this.ownerScopeWhere(user, 'group_standard:member:view');
    const [projects, topicCounts, memberLinks, opinionMemberRows, recent] = await Promise.all([
      this.prisma.client.groupStandardProject.findMany({
        where: { deletedAt: null, ...projectScope },
        select: {
          id: true,
          name: true,
          stage: true,
          stageChangedAt: true,
          associationId: true,
          association: { select: { id: true, name: true } },
        },
      }),
      this.prisma.client.groupStandardTopic.groupBy({
        by: ['status'],
        where: { deletedAt: null, ...topicScope },
        _count: { _all: true },
      }),
      this.prisma.client.groupStandardProjectMember.findMany({
        where: {
          deletedAt: null,
          project: { deletedAt: null, ...memberScope },
        },
        select: { memberId: true },
        distinct: ['memberId'],
      }),
      this.prisma.client.groupStandardOpinion.findMany({
        where: { deletedAt: null, project: { deletedAt: null, ...opinionScope } },
        select: { memberId: true },
        distinct: ['memberId'],
      }),
      this.prisma.client.groupStandardProject.findMany({
        where: { deletedAt: null, stageChangedAt: { gte: recentFrom }, ...projectScope },
        select: { id: true, name: true, stage: true, stageChangedAt: true },
        orderBy: { stageChangedAt: 'desc' },
        take: 20,
      }),
    ]);

    const stageCounts = new Map<string, number>();
    for (const project of projects) {
      stageCounts.set(project.stage, (stageCounts.get(project.stage) ?? 0) + 1);
    }
    const stageDistribution = GROUP_STANDARD_STAGE_ORDER.map((stage) => ({
      stage,
      count: stageCounts.get(stage.toUpperCase()) ?? 0,
    }));
    const establishedProjects = projects.filter((project) => ESTABLISHED_STAGES.has(project.stage));
    const published = projects.filter((project) => project.stage === 'PUBLISHED').length;
    const reserveTopics = topicCounts
      .filter((row) => ['RESEARCHING', 'PENDING_REVIEW', 'ON_HOLD'].includes(row.status))
      .reduce((sum, row) => sum + row._count._all, 0);

    const associationMap = new Map<string, { id: string | null; name: string; count: number }>();
    for (const project of establishedProjects) {
      const id = project.associationId;
      const name = project.association?.name ?? '其他';
      const key = id ?? '__other__';
      const current = associationMap.get(key) ?? { id, name, count: 0 };
      current.count += 1;
      associationMap.set(key, current);
    }
    const associationDistribution = Array.from(associationMap.values())
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
      .map((item) => ({
        associationId: item.id,
        name: item.name,
        count: item.count,
        percentage: roundPct(item.count, establishedProjects.length),
      }));

    const memberIds = Array.from(
      new Set([
        ...memberLinks.map((row) => row.memberId),
        ...opinionMemberRows.map((row) => row.memberId),
      ]),
    );
    const members = memberIds.length
      ? await this.prisma.client.groupStandardMember.findMany({
          where: { id: { in: memberIds }, deletedAt: null },
          select: { id: true, name: true, type: true },
        })
      : [];
    const [projectCounts, opinionCounts] = await Promise.all([
      this.prisma.client.groupStandardProjectMember.groupBy({
        by: ['memberId'],
        where: {
          memberId: { in: memberIds },
          deletedAt: null,
          project: { deletedAt: null, ...memberScope },
        },
        _count: { _all: true },
      }),
      this.prisma.client.groupStandardOpinion.groupBy({
        by: ['memberId'],
        where: {
          memberId: { in: memberIds },
          deletedAt: null,
          project: { deletedAt: null, ...opinionScope },
        },
        _count: { _all: true },
      }),
    ]);
    const projectCountMap = new Map(projectCounts.map((row) => [row.memberId, row._count._all]));
    const opinionCountMap = new Map(opinionCounts.map((row) => [row.memberId, row._count._all]));
    const topMembers = members
      .map((member) => {
        const projectCount = projectCountMap.get(member.id) ?? 0;
        const opinionCount = opinionCountMap.get(member.id) ?? 0;
        return {
          id: member.id,
          name: member.name,
          type: lower(member.type),
          score: calcGroupStandardContribution(projectCount, opinionCount),
          projectCount,
        };
      })
      .sort(
        (a, b) =>
          b.score - a.score || b.projectCount - a.projectCount || a.name.localeCompare(b.name, 'zh-CN'),
      )
      .slice(0, 5)
      .map(({ projectCount: _projectCount, ...rest }) => rest);

    const typeMap = new Map<string, number>();
    for (const member of members) {
      const key = lower(member.type);
      typeMap.set(key, (typeMap.get(key) ?? 0) + 1);
    }
    const memberTypeDistribution = Array.from(typeMap.entries())
      .map(([type, count]) => ({
        type,
        count,
        percentage: roundPct(count, members.length),
      }))
      .sort(
        (a, b) =>
          (Object.keys(GROUP_STANDARD_MEMBER_TYPE_LABELS) as string[]).indexOf(a.type) -
          (Object.keys(GROUP_STANDARD_MEMBER_TYPE_LABELS) as string[]).indexOf(b.type),
      );

    return {
      metrics: {
        published,
        established: establishedProjects.length,
        reserveTopics,
        memberCount: members.length,
      },
      stageDistribution,
      associationDistribution,
      topMembers,
      memberTypeDistribution,
      recentActivities: recent.map((project) => ({
        projectId: project.id,
        projectName: project.name,
        stage: lower(project.stage),
        stageLabel: GROUP_STANDARD_STAGE_LABELS[lower(project.stage) as keyof typeof GROUP_STANDARD_STAGE_LABELS],
        changedAt: isoDateTime(project.stageChangedAt),
      })),
    };
  }

  // ── 选题 ──────────────────────────────────────────────

  private topicWhere(query: GroupStandardTopicListQuery): Prisma.GroupStandardTopicWhereInput {
    return {
      deletedAt: null,
      ...(query.status ? { status: dbEnum(query.status) } : {}),
      ...(query.dimension ? { dimension: dbEnum(query.dimension) } : {}),
      ...(query.associationId ? { proposedAssociationId: query.associationId } : {}),
      ...(query.keyword
        ? {
            OR: [
              { name: { contains: query.keyword, mode: 'insensitive' } },
              { summary: { contains: query.keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  private topicOrderBy(
    query: GroupStandardTopicListQuery,
  ): Prisma.GroupStandardTopicOrderByWithRelationInput[] {
    const order = query.sortOrder === 'asc' ? 'asc' : 'desc';
    switch (query.sortBy) {
      case 'code':
        return [{ code: order }];
      case 'name':
        return [{ name: order }];
      case 'dimension':
        return [{ dimension: order }];
      case 'priority':
        return [{ priority: order }];
      case 'associationName':
        return [{ proposedAssociation: { name: order } }];
      case 'expectedStartDate':
        return [{ expectedStartDate: order }, { createdAt: 'desc' }];
      case 'status':
        return [{ status: order }, { updatedAt: 'desc' }];
      default:
        return [{ updatedAt: order }];
    }
  }

  async listTopics(
    query: GroupStandardTopicListQuery,
    user: AuthUser,
  ): Promise<GroupStandardTopicListDto> {
    const scopeWhere = this.ownerScopeWhere(user, 'group_standard:topic:view');
    const where: Prisma.GroupStandardTopicWhereInput = { ...this.topicWhere(query), ...scopeWhere };
    const [total, rows, stats] = await Promise.all([
      this.prisma.client.groupStandardTopic.count({ where }),
      this.prisma.client.groupStandardTopic.findMany({
        where,
        include: topicInclude,
        orderBy: this.topicOrderBy(query),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.client.groupStandardTopic.groupBy({
        by: ['status'],
        where: { deletedAt: null, ...scopeWhere },
        _count: { _all: true },
      }),
    ]);
    const summary: GroupStandardTopicStatsDto = {
      total: stats.reduce((sum, row) => sum + row._count._all, 0),
      researching: stats.find((row) => row.status === 'RESEARCHING')?._count._all ?? 0,
      pendingReview: stats.find((row) => row.status === 'PENDING_REVIEW')?._count._all ?? 0,
      onHold: stats.find((row) => row.status === 'ON_HOLD')?._count._all ?? 0,
    };
    return { total, items: rows.map(toTopicDto), summary };
  }

  async getTopic(id: string, user: AuthUser): Promise<GroupStandardTopicDto> {
    const row = await this.prisma.client.groupStandardTopic.findFirst({
      where: { id, deletedAt: null, ...this.ownerScopeWhere(user, 'group_standard:topic:view') },
      include: topicInclude,
    });
    if (!row) throw problem(404, 'NOT_FOUND', '选题不存在');
    return toTopicDto(row);
  }

  async createTopic(
    input: GroupStandardTopicInput,
    user: AuthUser,
  ): Promise<GroupStandardTopicDto> {
    assertRowInDataScope(user, 'group_standard:topic:manage', input.ownerId);
    const ownerName = await this.resolveOwner(input.ownerId);
    await this.assertAssociationSelectable(input.proposedAssociationId, null);
    const row = await this.withCodeRetry(async (tx) => {
      const code = await this.nextCode(tx, 'topic');
      return tx.groupStandardTopic.create({
        data: {
          tenantId: currentTenantId(),
          code,
          name: input.name,
          dimension: dbEnum(input.dimension),
          summary: input.summary,
          recommendation: input.recommendation,
          priority: dbEnum(input.priority),
          status: dbEnum(input.status ?? 'researching'),
          reviewNote: input.reviewNote,
          ownerId: input.ownerId,
          ownerName,
          proposedAssociationId: input.proposedAssociationId ?? null,
          expectedStartDate: parseDate(input.expectedStartDate),
        },
        include: topicInclude,
      });
    });
    return toTopicDto(row);
  }

  async updateTopic(
    id: string,
    input: GroupStandardTopicUpdateInput,
    user: AuthUser,
  ): Promise<GroupStandardTopicDto> {
    const current = await this.prisma.client.groupStandardTopic.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, status: true, proposedAssociationId: true, ownerId: true },
    });
    if (!current) throw problem(404, 'NOT_FOUND', '选题不存在');
    assertRowInDataScope(user, 'group_standard:topic:manage', current.ownerId);
    assertRowInDataScope(user, 'group_standard:topic:manage', input.ownerId);
    if (current.status === 'CONVERTED') {
      throw problem(409, 'TOPIC_CONVERTED', '选题已转项目，不能再编辑');
    }
    const ownerName = await this.resolveOwner(input.ownerId);
    await this.assertAssociationSelectable(input.proposedAssociationId, current.proposedAssociationId);
    const row = await this.prisma.client.groupStandardTopic.updateMany({
      where: { id, deletedAt: null },
      data: {
        name: input.name,
        dimension: dbEnum(input.dimension),
        summary: input.summary,
        recommendation: input.recommendation,
        priority: dbEnum(input.priority),
        status: dbEnum(input.status ?? 'researching'),
        reviewNote: input.reviewNote,
        ownerId: input.ownerId,
        ownerName,
        proposedAssociationId: input.proposedAssociationId ?? null,
        expectedStartDate: parseDate(input.expectedStartDate),
      },
    });
    if (row.count === 0) throw problem(404, 'NOT_FOUND', '选题不存在');
    return this.getTopic(id, user);
  }

  async deleteTopic(id: string, user: AuthUser): Promise<void> {
    const current = await this.prisma.client.groupStandardTopic.findFirst({
      where: { id, deletedAt: null },
      select: { ownerId: true, status: true },
    });
    if (!current) throw problem(404, 'NOT_FOUND', '选题不存在');
    assertRowInDataScope(user, 'group_standard:topic:manage', current.ownerId);
    if (current.status === 'CONVERTED') {
      throw problem(409, 'TOPIC_NOT_DELETABLE', '选题已转项目，不能删除');
    }
    await this.prisma.client.groupStandardTopic.updateMany({
      where: { id, deletedAt: null, status: { not: 'CONVERTED' } },
      data: { deletedAt: new Date() },
    });
  }

  async approveTopic(id: string, user: AuthUser): Promise<GroupStandardProjectDto> {
    const created = await this.withCodeRetry(async (tx) => {
      const topic = await tx.groupStandardTopic.findFirst({
        where: { id, deletedAt: null },
        select: {
          id: true,
          name: true,
          dimension: true,
          ownerId: true,
          ownerName: true,
          proposedAssociationId: true,
          status: true,
        },
      });
      if (!topic) throw problem(404, 'NOT_FOUND', '选题不存在');
      assertRowInDataScope(user, 'group_standard:topic:approve', topic.ownerId);
      if (topic.status !== 'PENDING_REVIEW') {
        throw problem(409, 'TOPIC_NOT_APPROVABLE', '仅待评审选题可批准');
      }
      const updated = await tx.groupStandardTopic.updateMany({
        where: { id, deletedAt: null, status: 'PENDING_REVIEW' },
        data: { status: 'CONVERTED' },
      });
      if (updated.count === 0) {
        throw problem(409, 'TOPIC_NOT_APPROVABLE', '选题状态已变化，请刷新后重试');
      }
      const code = await this.nextCode(tx, 'project');
      return tx.groupStandardProject.create({
        data: {
          tenantId: currentTenantId(),
          code,
          name: topic.name,
          dimension: topic.dimension,
          ownerId: topic.ownerId,
          ownerName: topic.ownerName,
          associationId: topic.proposedAssociationId,
          sourceTopicId: topic.id,
          stage: 'TOPIC_PLANNING',
        },
        include: projectDetailInclude,
      });
    });
    return toProjectDto(created, 0);
  }

  // ── 项目 ──────────────────────────────────────────────

  private projectWhere(query: GroupStandardProjectListQuery): Prisma.GroupStandardProjectWhereInput {
    return {
      deletedAt: null,
      ...(query.dimension ? { dimension: dbEnum(query.dimension) } : {}),
      ...(query.associationId ? { associationId: query.associationId } : {}),
      ...(query.stage ? { stage: dbEnum(query.stage) } : {}),
      ...(query.ownerId ? { ownerId: query.ownerId } : {}),
      ...(query.memberId
        ? { members: { some: { memberId: query.memberId, deletedAt: null } } }
        : {}),
      ...(query.keyword
        ? {
            OR: [
              { name: { contains: query.keyword, mode: 'insensitive' } },
              { standardCode: { contains: query.keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  private projectOrderBy(
    query: GroupStandardProjectListQuery,
  ): Prisma.GroupStandardProjectOrderByWithRelationInput[] {
    const order = query.sortOrder === 'asc' ? 'asc' : 'desc';
    switch (query.sortBy) {
      case 'name':
        return [{ name: order }];
      case 'dimension':
        return [{ dimension: order }];
      case 'associationName':
        return [{ association: { name: order } }];
      case 'stage':
        return [{ stage: order }, { updatedAt: 'desc' }];
      case 'filingDate':
        return [{ filingDate: order }, { createdAt: 'desc' }];
      case 'opinionDeadline':
        return [{ opinionDeadline: order }, { createdAt: 'desc' }];
      case 'publishDate':
        return [{ publishDate: order }, { createdAt: 'desc' }];
      default:
        return [{ updatedAt: order }];
    }
  }

  async listProjects(
    query: GroupStandardProjectListQuery,
    user: AuthUser,
  ): Promise<GroupStandardProjectListDto> {
    const where: Prisma.GroupStandardProjectWhereInput = {
      ...this.projectWhere(query),
      ...this.ownerScopeWhere(user, 'group_standard:project:view'),
    };
    const [total, rows, memberCountTotal] = await Promise.all([
      this.prisma.client.groupStandardProject.count({ where }),
      this.prisma.client.groupStandardProject.findMany({
        where,
        include: projectListInclude,
        orderBy: this.projectOrderBy(query),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.client.groupStandardProjectMember.count({
        where: { deletedAt: null, project: where },
      }),
    ]);
    return { total, items: rows.map(toProjectListDto), summary: { memberCountTotal } };
  }

  async getProject(id: string, user: AuthUser): Promise<GroupStandardProjectDto> {
    const row = await this.prisma.client.groupStandardProject.findFirst({
      where: { id, deletedAt: null, ...this.ownerScopeWhere(user, 'group_standard:project:view') },
      include: projectDetailInclude,
    });
    if (!row) throw problem(404, 'NOT_FOUND', '项目不存在');
    const opinionCount = await this.prisma.client.groupStandardOpinion.count({
      where: {
        projectId: id,
        deletedAt: null,
        project: { ...this.ownerScopeWhere(user, 'group_standard:opinion:view') },
      },
    });
    return toProjectDto(row, opinionCount);
  }

  private async assertMembersConfirmed(memberIds: string[]): Promise<void> {
    if (memberIds.length === 0) return;
    const count = await this.prisma.client.groupStandardMember.count({
      where: { id: { in: memberIds }, deletedAt: null, intentionStatus: 'CONFIRMED' },
    });
    if (count !== new Set(memberIds).size) {
      throw problem(400, 'MEMBER_UNAVAILABLE', '最终参编单位必须为已确认参加的单位');
    }
  }

  private async syncProjectMembers(
    tx: Prisma.TransactionClient,
    projectId: string,
    memberIds: string[],
  ): Promise<void> {
    const unique = Array.from(new Set(memberIds));
    const existing = await tx.groupStandardProjectMember.findMany({
      where: { projectId },
      select: { id: true, memberId: true, deletedAt: true },
    });
    const existingMap = new Map(existing.map((row) => [row.memberId, row]));
    const keep = new Set(unique);
    const removeIds = existing
      .filter((row) => row.deletedAt === null && !keep.has(row.memberId))
      .map((row) => row.id);
    if (removeIds.length > 0) {
      await tx.groupStandardProjectMember.updateMany({
        where: { id: { in: removeIds } },
        data: { deletedAt: new Date() },
      });
    }
    for (const memberId of unique) {
      const row = existingMap.get(memberId);
      if (!row) {
        await tx.groupStandardProjectMember.create({
          data: { tenantId: currentTenantId(), projectId, memberId },
        });
      } else if (row.deletedAt) {
        await tx.groupStandardProjectMember.updateMany({
          where: { id: row.id },
          data: { deletedAt: null },
        });
      }
    }
  }

  async updateProject(
    id: string,
    input: GroupStandardProjectUpdateInput,
    user: AuthUser,
  ): Promise<GroupStandardProjectDto> {
    const current = await this.assertProjectInScope(id, user, 'group_standard:project:manage');
    assertRowInDataScope(user, 'group_standard:project:manage', input.ownerId);
    await this.assertAssociationSelectable(input.associationId, current.associationId);
    await this.assertMembersConfirmed(input.memberIds);
    const ownerName = await this.resolveOwner(input.ownerId);
    const standardCode = input.standardCode?.trim() || null;
    const stageChanged = lower(current.stage) !== input.stage;
    try {
      await this.prisma.client.$transaction(async (tx) => {
        await tx.groupStandardProject.updateMany({
          where: { id },
          data: {
            name: input.name,
            dimension: dbEnum(input.dimension),
            associationId: input.associationId ?? null,
            standardCode,
            stage: dbEnum(input.stage),
            ownerId: input.ownerId,
            ownerName,
            ...(stageChanged ? { stageChangedAt: new Date() } : {}),
            filingDate: parseDate(input.filingDate),
            opinionDeadline: parseDate(input.opinionDeadline),
            publishDate: parseDate(input.publishDate),
            summary: input.summary,
          },
        });
        await this.syncProjectMembers(tx, id, input.memberIds);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw problem(409, 'STANDARD_CODE_TAKEN', '标准编号已存在');
      }
      throw error;
    }
    return this.getProject(id, user);
  }

  async standardCodeSuggestion(
    query: GroupStandardStandardCodeQuery,
  ): Promise<GroupStandardStandardCodeSuggestionDto> {
    if (!query.associationId) return { suggestion: '' };
    const association = await this.prisma.client.groupStandardAssociation.findFirst({
      where: { id: query.associationId, deletedAt: null },
      select: { associationCode: true },
    });
    if (!association?.associationCode) return { suggestion: '' };
    const year = query.year ?? currentYear();
    const rows = await this.prisma.client.groupStandardProject.findMany({
      where: {
        deletedAt: null,
        standardCode: { startsWith: `T/${association.associationCode} ` },
      },
      select: { standardCode: true },
    });
    return {
      suggestion:
        suggestGroupStandardCode(
          association.associationCode,
          year,
          rows.map((row) => row.standardCode!).filter((value): value is string => Boolean(value)),
        ) ?? '',
    };
  }

  // ── 项目附件 ──────────────────────────────────────────

  private documentDir(tenantId: string, projectId: string): string {
    return resolve(process.env.UPLOAD_DIR ?? 'uploads', 'group-standard', tenantId, projectId);
  }

  async uploadDocument(
    projectId: string,
    category: string,
    file: UploadedFileLike,
    user: AuthUser,
  ): Promise<GroupStandardDocumentDto> {
    await this.assertProjectInScope(projectId, user, 'group_standard:project:view');
    // multipart 文件名以 UTF-8 传输，multer 默认按 latin1 解码，需还原中文文件名
    const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const allowed = new Set(['.pdf', '.doc', '.docx', '.xls', '.xlsx']);
    const extension = extname(originalName).toLowerCase();
    if (!allowed.has(extension)) {
      throw problem(400, 'FILE_TYPE_INVALID', '仅支持 PDF / Word / Excel 文件');
    }
    if (file.size > 50 * 1024 * 1024) {
      throw problem(400, 'FILE_TOO_LARGE', '单个文件不能超过 50MB');
    }
    const tenantId = currentTenantId();
    const dir = this.documentDir(tenantId, projectId);
    await mkdir(dir, { recursive: true });
    const safeName = originalName.replace(/[^\w.\-()\u4e00-\u9fa5]/g, '_').slice(-120);
    const storageKey = `${randomUUID()}-${safeName}`;
    const absolute = resolve(dir, storageKey);
    await mkdir(resolve(dir), { recursive: true });
    const { writeFile } = await import('node:fs/promises');
    await writeFile(absolute, file.buffer);
    const row = await this.prisma.client.groupStandardDocument.create({
      data: {
        tenantId,
        projectId,
        category: dbEnum(category),
        fileName: originalName.slice(0, 255),
        fileSize: file.size,
        mimeType: file.mimetype || 'application/octet-stream',
        storageKey,
        uploadedById: user.userId,
        uploadedByName: user.username,
      },
    });
    return {
      id: row.id,
      category: lower(row.category),
      fileName: row.fileName,
      fileSize: row.fileSize,
      mimeType: row.mimeType,
      uploadedById: row.uploadedById,
      uploadedByName: row.uploadedByName,
      createdAt: isoDateTime(row.createdAt),
    };
  }

  async documentForDownload(
    id: string,
    user: AuthUser,
  ): Promise<{
    absolutePath: string;
    fileName: string;
    mimeType: string;
  }> {
    const row = await this.prisma.client.groupStandardDocument.findFirst({
      where: {
        id,
        deletedAt: null,
        project: {
          deletedAt: null,
          ...this.ownerScopeWhere(user, 'group_standard:project:view'),
        },
      },
      select: {
        tenantId: true,
        projectId: true,
        storageKey: true,
        fileName: true,
        mimeType: true,
      },
    });
    if (!row) throw problem(404, 'NOT_FOUND', '附件不存在');
    return {
      absolutePath: resolve(this.documentDir(row.tenantId, row.projectId), row.storageKey),
      fileName: row.fileName,
      mimeType: row.mimeType,
    };
  }

  async deleteDocument(id: string, user: AuthUser): Promise<void> {
    const row = await this.prisma.client.groupStandardDocument.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, tenantId: true, projectId: true, storageKey: true, uploadedById: true },
    });
    if (!row) throw problem(404, 'NOT_FOUND', '附件不存在');
    assertRowInDataScope(user, 'group_standard:document:delete', row.uploadedById);
    await this.prisma.client.groupStandardDocument.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    await unlink(resolve(this.documentDir(row.tenantId, row.projectId), row.storageKey)).catch(
      () => undefined,
    );
  }

  // ── 导入导出 ──────────────────────────────────────────

  private async workbookBuffer(workbook: ExcelJS.Workbook): Promise<Buffer> {
    const value = await workbook.xlsx.writeBuffer();
    return Buffer.from(value);
  }

  private headerWorkbook(sheetName: string, headers: string[]): ExcelJS.Workbook {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(sheetName);
    sheet.addRow(headers);
    sheet.getRow(1).font = { bold: true };
    sheet.columns = headers.map((header) => ({ width: Math.max(14, header.length * 2) }));
    return workbook;
  }

  async projectImportTemplate(): Promise<Buffer> {
    return this.workbookBuffer(
      this.headerWorkbook('项目导入', [
        '团标题目',
        '所属维度',
        '所属协会',
        '项目负责人',
        '当前阶段',
        '标准编号',
        '立项时间',
        '征求意见截止日',
        '发布日期',
        '项目简介',
        '最终参编单位',
      ]),
    );
  }

  async opinionImportTemplate(): Promise<Buffer> {
    return this.workbookBuffer(
      this.headerWorkbook('意见导入', [
        '团标题目',
        '所属协会',
        '提出单位',
        '联系人',
        '联系电话',
        '条款编号',
        '现稿内容',
        '修改建议',
        '理由 / 依据',
        '提交时间',
      ]),
    );
  }

  private labelToValue<T extends string>(labels: Record<T, string>): Map<string, T> {
    const entries = Object.entries(labels) as Array<[T, string]>;
    return new Map(entries.map(([value, label]): [string, T] => [label, value]));
  }

  private cell(row: ExcelJS.Row, index: number): string {
    return String(row.getCell(index).text ?? '').trim();
  }

  async importProjects(buffer: Buffer, user: AuthUser): Promise<GroupStandardImportResultDto> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as never);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw problem(400, 'IMPORT_EMPTY', '导入文件没有工作表');
    const dimensionMap = this.labelToValue(GROUP_STANDARD_DIMENSION_LABELS);
    const stageMap = this.labelToValue(GROUP_STANDARD_STAGE_LABELS);
    const result: GroupStandardImportResultDto = { success: 0, skipped: 0, failed: 0, errors: [] };
    const rows = sheet.getRows(2, 2000) ?? [];
    for (const row of rows) {
      const rowNumber = row.number;
      const name = this.cell(row, 1);
      if (!name) continue;
      try {
        const dimension = dimensionMap.get(this.cell(row, 2));
        if (!dimension) throw problem(400, 'DIMENSION_INVALID', '所属维度无法识别');
        const associationName = this.cell(row, 3);
        const association = associationName
          ? await this.prisma.client.groupStandardAssociation.findFirst({
              where: { name: associationName, deletedAt: null },
              select: { id: true },
            })
          : null;
        if (associationName && !association) {
          throw problem(400, 'ASSOCIATION_NOT_FOUND', '所属协会不存在');
        }
        const ownerName = this.cell(row, 4);
        const owner = (await this.auth.listUserOptions()).find((item) => item.name === ownerName);
        if (!owner) throw problem(400, 'OWNER_NOT_FOUND', '项目负责人不存在');
        assertRowInDataScope(user, 'group_standard:project:manage', owner.id);
        const stageLabel = this.cell(row, 5);
        const stage = stageLabel ? stageMap.get(stageLabel) : 'topic_planning';
        if (!stage) throw problem(400, 'STAGE_INVALID', '当前阶段无法识别');
        const duplicate = await this.prisma.client.groupStandardProject.count({
          where: { name, deletedAt: null, associationId: association?.id ?? null },
        });
        if (duplicate > 0) {
          result.skipped += 1;
          continue;
        }
        const memberNames = this.cell(row, 11)
          .split(/[;；]/)
          .map((value) => value.trim())
          .filter(Boolean);
        const members = memberNames.length
          ? await this.prisma.client.groupStandardMember.findMany({
              where: { name: { in: memberNames }, deletedAt: null, intentionStatus: 'CONFIRMED' },
              select: { id: true, name: true },
            })
          : [];
        if (members.length !== memberNames.length) {
          throw problem(400, 'MEMBER_NOT_FOUND', '最终参编单位不存在或未确认参加');
        }
        await this.withCodeRetry(async (tx) => {
          const code = await this.nextCode(tx, 'project');
          const project = await tx.groupStandardProject.create({
            data: {
              tenantId: currentTenantId(),
              code,
              name,
              dimension: dbEnum(dimension),
              associationId: association?.id ?? null,
              ownerId: owner.id,
              ownerName: owner.name,
              stage: dbEnum(stage),
              standardCode: this.cell(row, 6) || null,
              filingDate: parseDate(this.cell(row, 7) || null),
              opinionDeadline: parseDate(this.cell(row, 8) || null),
              publishDate: parseDate(this.cell(row, 9) || null),
              summary: this.cell(row, 10),
            },
          });
          for (const member of members) {
            await tx.groupStandardProjectMember.create({
              data: { tenantId: currentTenantId(), projectId: project.id, memberId: member.id },
            });
          }
          return project;
        });
        result.success += 1;
      } catch (error) {
        result.failed += 1;
        const message =
          typeof error === 'object' && error && 'getResponse' in error
            ? JSON.stringify((error as { getResponse: () => unknown }).getResponse())
            : error instanceof Error
              ? error.message
              : '导入失败';
        result.errors.push({ row: rowNumber, message });
      }
    }
    return result;
  }

  async exportProjects(
    query: GroupStandardProjectListQuery,
    range: 'filtered' | 'all',
    user: AuthUser,
  ): Promise<Buffer> {
    const rows = await this.prisma.client.groupStandardProject.findMany({
      where: {
        deletedAt: null,
        ...this.ownerScopeWhere(user, 'group_standard:project:view'),
        ...(range === 'all' ? {} : this.projectWhere(query)),
      },
      include: projectListInclude,
      orderBy: { updatedAt: 'desc' },
      take: 5000,
    });
    const workbook = this.headerWorkbook('项目台账', [
      '团标题目',
      '标准编号',
      '所属维度',
      '所属协会',
      '当前阶段',
      '立项时间',
      '意见截止日',
      '发布时间',
      '负责人',
      '参编单位',
    ]);
    const sheet = workbook.worksheets[0]!;
    for (const row of rows) {
      sheet.addRow([
        row.name,
        row.standardCode ?? '待编制',
        GROUP_STANDARD_DIMENSION_LABELS[row.dimension.toLowerCase() as keyof typeof GROUP_STANDARD_DIMENSION_LABELS],
        row.association?.name ?? '其他',
        GROUP_STANDARD_STAGE_LABELS[row.stage.toLowerCase() as keyof typeof GROUP_STANDARD_STAGE_LABELS],
        isoDate(row.filingDate) ?? '',
        isoDate(row.opinionDeadline) ?? '',
        isoDate(row.publishDate) ?? '',
        row.ownerName,
        row.members.length,
      ]);
    }
    return this.workbookBuffer(workbook);
  }

  async importOpinions(buffer: Buffer, user: AuthUser): Promise<GroupStandardImportResultDto> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as never);
    const sheet = workbook.worksheets[0];
    if (!sheet) throw problem(400, 'IMPORT_EMPTY', '导入文件没有工作表');
    const result: GroupStandardImportResultDto = { success: 0, skipped: 0, failed: 0, errors: [] };
    const rows = sheet.getRows(2, 2000) ?? [];
    for (const row of rows) {
      const rowNumber = row.number;
      const projectName = this.cell(row, 1);
      if (!projectName) continue;
      try {
        const associationName = this.cell(row, 2);
        const projects = await this.prisma.client.groupStandardProject.findMany({
          where: {
            name: projectName,
            deletedAt: null,
            ...this.ownerScopeWhere(user, 'group_standard:opinion:import'),
            ...(associationName
              ? { association: { name: associationName } }
              : { associationId: null }),
          },
          select: { id: true },
        });
        if (projects.length !== 1) {
          throw problem(400, 'PROJECT_MATCH_FAILED', '项目匹配失败或存在歧义');
        }
        const memberName = this.cell(row, 3);
        const members = await this.prisma.client.groupStandardMember.findMany({
          where: { name: memberName, deletedAt: null },
          select: { id: true, name: true, contact: true, phone: true },
        });
        if (members.length !== 1) {
          throw problem(400, 'MEMBER_MATCH_FAILED', '提出单位匹配失败或存在歧义');
        }
        const member = members[0]!;
        await this.withCodeRetry(async (tx) => {
          const code = await this.nextCode(tx, 'opinion');
          return tx.groupStandardOpinion.create({
            data: {
              tenantId: currentTenantId(),
              code,
              projectId: projects[0]!.id,
              memberId: member.id,
              memberName: member.name,
              contactName: this.cell(row, 4) || member.contact,
              contactPhone: this.cell(row, 5) || member.phone,
              clauseNo: this.cell(row, 6),
              currentText: this.cell(row, 7),
              suggestion: this.cell(row, 8),
              reason: this.cell(row, 9),
              submittedAt: parseDate(this.cell(row, 10) || null),
            },
          });
        });
        result.success += 1;
      } catch (error) {
        result.failed += 1;
        result.errors.push({
          row: rowNumber,
          message: error instanceof Error ? error.message : '导入失败',
        });
      }
    }
    return result;
  }

  async exportOpinions(
    query: GroupStandardOpinionListQuery,
    range: 'filtered' | 'all',
    user: AuthUser,
  ): Promise<Buffer> {
    const scopeWhere: Prisma.GroupStandardOpinionWhereInput = {
      project: { deletedAt: null, ...this.ownerScopeWhere(user, 'group_standard:opinion:view') },
    };
    const rows = await this.prisma.client.groupStandardOpinion.findMany({
      where:
        range === 'all'
          ? { deletedAt: null, ...scopeWhere }
          : this.opinionWhere(query, user),
      include: opinionInclude,
      orderBy: { submittedAt: 'desc' },
      take: 5000,
    });
    const workbook = this.headerWorkbook('征集意见', [
      '意见编号',
      '团标题目',
      '所属协会',
      '提出单位',
      '联系人',
      '联系电话',
      '条款编号',
      '现稿内容',
      '修改建议',
      '理由 / 依据',
      '提交时间',
      '处理状态',
      '处理说明',
    ]);
    const sheet = workbook.worksheets[0]!;
    for (const row of rows) {
      sheet.addRow([
        row.code,
        row.project.name,
        row.project.association?.name ?? '其他',
        row.memberName,
        row.contactName,
        this.maskPhone(row.contactPhone),
        row.clauseNo,
        row.currentText,
        row.suggestion,
        row.reason,
        isoDate(row.submittedAt) ?? '',
        row.status,
        row.responseNote,
      ]);
    }
    return this.workbookBuffer(workbook);
  }

  async exportMembers(
    query: GroupStandardMemberListQuery,
    range: 'filtered' | 'all',
    user: AuthUser,
  ): Promise<Buffer> {
    const rows = await this.prisma.client.groupStandardMember.findMany({
      where: {
        deletedAt: null,
        ...(range === 'all' ? {} : this.memberWhere(query)),
        ...this.memberViewWhere(user),
      },
      orderBy: { updatedAt: 'desc' },
      take: 5000,
    });
    const maps = await this.memberCountMaps(rows.map((row) => row.id));
    const workbook = this.headerWorkbook('参编单位', [
      '单位编号',
      '单位名称',
      '单位类型',
      '联系人 / 职务',
      '联系电话',
      '来源渠道',
      '意向状态',
      '所属项目数',
      '贡献度',
      '参与角色',
      '备注',
    ]);
    const sheet = workbook.worksheets[0]!;
    for (const row of rows) {
      const projectCount = maps.projectCount.get(row.id) ?? 0;
      const opinionCount = maps.opinionCount.get(row.id) ?? 0;
      const contribution = calcGroupStandardContribution(projectCount, opinionCount);
      sheet.addRow([
        row.code,
        row.name,
        GROUP_STANDARD_MEMBER_TYPE_LABELS[row.type.toLowerCase() as keyof typeof GROUP_STANDARD_MEMBER_TYPE_LABELS],
        row.contact,
        this.maskPhone(row.phone),
        row.sourceChannel,
        row.intentionStatus,
        projectCount,
        formatGroupStandardContribution(contribution, projectCount, opinionCount),
        row.participationRole ?? '',
        row.note,
      ]);
    }
    return this.workbookBuffer(workbook);
  }

  private maskPhone(phone: string): string {
    return phone.length > 7 ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : phone;
  }

  // ── 意见 ──────────────────────────────────────────────

  private opinionWhere(
    query: GroupStandardOpinionListQuery,
    user: AuthUser,
  ): Prisma.GroupStandardOpinionWhereInput {
    return {
      deletedAt: null,
      ...(query.projectId ? { projectId: query.projectId } : {}),
      ...(query.memberId ? { memberId: query.memberId } : {}),
      ...(query.status ? { status: dbEnum(query.status) } : {}),
      ...(query.clauseNo ? { clauseNo: { contains: query.clauseNo, mode: 'insensitive' } } : {}),
      ...(query.submittedFrom || query.submittedTo
        ? {
            submittedAt: {
              ...(query.submittedFrom ? { gte: parseDate(query.submittedFrom)! } : {}),
              ...(query.submittedTo ? { lte: parseDate(query.submittedTo)! } : {}),
            },
          }
        : {}),
      project: {
        deletedAt: null,
        ...(query.associationId ? { associationId: query.associationId } : {}),
        ...this.ownerScopeWhere(user, 'group_standard:opinion:view'),
      },
    };
  }

  private opinionOrderBy(
    query: GroupStandardOpinionListQuery,
  ): Prisma.GroupStandardOpinionOrderByWithRelationInput[] {
    const order = query.sortOrder === 'asc' ? 'asc' : 'desc';
    switch (query.sortBy) {
      case 'code':
        return [{ code: order }];
      case 'projectName':
        return [{ project: { name: order } }];
      case 'memberName':
        return [{ memberName: order }];
      case 'clauseNo':
        return [{ clauseNo: order }];
      case 'status':
        return [{ status: order }, { createdAt: 'desc' }];
      default:
        return [{ submittedAt: order }, { createdAt: order }];
    }
  }

  async listOpinions(
    query: GroupStandardOpinionListQuery,
    user: AuthUser,
  ): Promise<GroupStandardOpinionListDto> {
    const where = this.opinionWhere(query, user);
    const [total, rows, stats] = await Promise.all([
      this.prisma.client.groupStandardOpinion.count({ where }),
      this.prisma.client.groupStandardOpinion.findMany({
        where,
        include: opinionInclude,
        orderBy: this.opinionOrderBy(query),
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.client.groupStandardOpinion.groupBy({
        by: ['status'],
        where,
        _count: { _all: true },
      }),
    ]);
    return {
      total,
      items: rows.map(toOpinionDto),
      summary: {
        total,
        pending: stats.find((row) => row.status === 'PENDING')?._count._all ?? 0,
        accepted: stats.find((row) => row.status === 'ACCEPTED')?._count._all ?? 0,
        partiallyAccepted: stats.find((row) => row.status === 'PARTIALLY_ACCEPTED')?._count._all ?? 0,
        rejected: stats.find((row) => row.status === 'REJECTED')?._count._all ?? 0,
      },
    };
  }

  async getOpinion(id: string, user: AuthUser): Promise<GroupStandardOpinionDto> {
    const row = await this.prisma.client.groupStandardOpinion.findFirst({
      where: {
        id,
        deletedAt: null,
        project: {
          deletedAt: null,
          ...this.ownerScopeWhere(user, 'group_standard:opinion:view'),
        },
      },
      include: opinionInclude,
    });
    if (!row) throw problem(404, 'NOT_FOUND', '意见不存在');
    return toOpinionDto(row);
  }

  private async resolveMember(memberId: string): Promise<{
    id: string;
    name: string;
    contact: string;
    phone: string;
  }> {
    const member = await this.prisma.client.groupStandardMember.findFirst({
      where: { id: memberId, deletedAt: null },
      select: { id: true, name: true, contact: true, phone: true },
    });
    if (!member) throw problem(400, 'MEMBER_NOT_FOUND', '提出单位不存在');
    return member;
  }

  async createOpinion(
    input: GroupStandardOpinionInput,
    user: AuthUser,
  ): Promise<GroupStandardOpinionDto> {
    await this.assertProjectInScope(input.projectId, user, 'group_standard:opinion:manage');
    const member = await this.resolveMember(input.memberId);
    const row = await this.withCodeRetry(async (tx) => {
      const code = await this.nextCode(tx, 'opinion');
      return tx.groupStandardOpinion.create({
        data: {
          tenantId: currentTenantId(),
          code,
          projectId: input.projectId,
          memberId: member.id,
          memberName: member.name,
          contactName: input.contactName,
          contactPhone: input.contactPhone,
          clauseNo: input.clauseNo,
          currentText: input.currentText,
          suggestion: input.suggestion,
          reason: input.reason,
          submittedAt: parseDate(input.submittedAt),
          status: 'PENDING',
        },
        include: opinionInclude,
      });
    });
    return toOpinionDto(row);
  }

  async updateOpinion(
    id: string,
    input: GroupStandardOpinionUpdateInput,
    user: AuthUser,
  ): Promise<GroupStandardOpinionDto> {
    const opinion = await this.prisma.client.groupStandardOpinion.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, projectId: true, project: { select: { ownerId: true } } },
    });
    if (!opinion) throw problem(404, 'NOT_FOUND', '意见不存在');
    assertRowInDataScope(user, 'group_standard:opinion:manage', opinion.project.ownerId);
    const member = await this.resolveMember(input.memberId);
    const row = await this.prisma.client.groupStandardOpinion.updateMany({
      where: { id, deletedAt: null },
      data: {
        memberId: member.id,
        memberName: member.name,
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        clauseNo: input.clauseNo,
        currentText: input.currentText,
        suggestion: input.suggestion,
        reason: input.reason,
        submittedAt: parseDate(input.submittedAt),
      },
    });
    if (row.count === 0) throw problem(404, 'NOT_FOUND', '意见不存在');
    return this.getOpinion(id, user);
  }

  async handleOpinion(
    id: string,
    input: GroupStandardOpinionHandleInput,
    user: AuthUser,
  ): Promise<GroupStandardOpinionDto> {
    const opinion = await this.prisma.client.groupStandardOpinion.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, projectId: true, project: { select: { ownerId: true } } },
    });
    if (!opinion) throw problem(404, 'NOT_FOUND', '意见不存在');
    assertRowInDataScope(user, 'group_standard:opinion:manage', opinion.project.ownerId);
    if (
      (input.status === 'partially_accepted' || input.status === 'rejected') &&
      !input.responseNote.trim()
    ) {
      throw problem(400, 'RESPONSE_NOTE_REQUIRED', '部分采纳 / 不采纳必须填写处理说明');
    }
    const row = await this.prisma.client.groupStandardOpinion.updateMany({
      where: { id, deletedAt: null },
      data: { status: dbEnum(input.status), responseNote: input.responseNote },
    });
    if (row.count === 0) throw problem(404, 'NOT_FOUND', '意见不存在');
    return this.getOpinion(id, user);
  }

  async deleteOpinion(id: string, user: AuthUser): Promise<void> {
    const opinion = await this.prisma.client.groupStandardOpinion.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, projectId: true, project: { select: { ownerId: true } } },
    });
    if (!opinion) throw problem(404, 'NOT_FOUND', '意见不存在');
    assertRowInDataScope(user, 'group_standard:opinion:manage', opinion.project.ownerId);
    await this.prisma.client.groupStandardOpinion.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
  }

  // ── 参编单位 ──────────────────────────────────────────

  private memberWhere(query: GroupStandardMemberListQuery): Prisma.GroupStandardMemberWhereInput {
    return {
      deletedAt: null,
      ...(query.type ? { type: dbEnum(query.type) } : {}),
      ...(query.sourceChannel ? { sourceChannel: dbEnum(query.sourceChannel) } : {}),
      ...(query.intentionStatus ? { intentionStatus: dbEnum(query.intentionStatus) } : {}),
      ...(query.keyword
        ? { name: { contains: query.keyword, mode: 'insensitive' } }
        : {}),
    };
  }

  private async memberCountMaps(ids: string[]): Promise<{
    projectCount: Map<string, number>;
    opinionCount: Map<string, number>;
    projectIds: Map<string, string[]>;
    projects: Map<string, { id: string; name: string }[]>;
  }> {
    if (ids.length === 0) {
      return {
        projectCount: new Map(),
        opinionCount: new Map(),
        projectIds: new Map(),
        projects: new Map(),
      };
    }
    const [projects, opinions, links] = await Promise.all([
      this.prisma.client.groupStandardProjectMember.groupBy({
        by: ['memberId'],
        where: { memberId: { in: ids }, deletedAt: null, project: { deletedAt: null } },
        _count: { _all: true },
      }),
      this.prisma.client.groupStandardOpinion.groupBy({
        by: ['memberId'],
        where: { memberId: { in: ids }, deletedAt: null },
        _count: { _all: true },
      }),
      this.prisma.client.groupStandardProjectMember.findMany({
        where: { memberId: { in: ids }, deletedAt: null, project: { deletedAt: null } },
        select: { memberId: true, projectId: true, project: { select: { id: true, name: true } } },
      }),
    ]);
    const projectIds = new Map<string, string[]>();
    const projectRefs = new Map<string, { id: string; name: string }[]>();
    for (const link of links) {
      const list = projectIds.get(link.memberId) ?? [];
      list.push(link.projectId);
      projectIds.set(link.memberId, list);
      const refs = projectRefs.get(link.memberId) ?? [];
      refs.push({ id: link.project.id, name: link.project.name });
      projectRefs.set(link.memberId, refs);
    }
    return {
      projectCount: new Map(projects.map((row) => [row.memberId, row._count._all])),
      opinionCount: new Map(opinions.map((row) => [row.memberId, row._count._all])),
      projectIds,
      projects: projectRefs,
    };
  }

  private async memberStats(
    user: AuthUser,
  ): Promise<Omit<GroupStandardMemberStatsDto, 'projectCountTotal'>> {
    const rows = await this.prisma.client.groupStandardMember.groupBy({
      by: ['type'],
      where: { deletedAt: null, ...this.memberViewWhere(user) },
      _count: { _all: true },
    });
    const total = rows.reduce((sum, row) => sum + row._count._all, 0);
    const typeOrder = Object.keys(GROUP_STANDARD_MEMBER_TYPE_LABELS);
    return {
      total,
      typeDistribution: rows
        .map((row) => ({
          type: lower(row.type),
          count: row._count._all,
          percentage: roundPct(row._count._all, total),
        }))
        .sort((a, b) => typeOrder.indexOf(a.type) - typeOrder.indexOf(b.type)),
    };
  }

  private toMemberDto(
    row: {
      id: string;
      code: string;
      name: string;
      type: string;
      contact: string;
      phone: string;
      sourceChannel: string;
      intentionStatus: string;
      participationRole: string | null;
      note: string;
      createdAt: Date;
      updatedAt: Date;
    },
    projectCount: number,
    opinionCount: number,
    projectIds: string[],
    projects: { id: string; name: string }[],
    warnings: string[] = [],
  ): GroupStandardMemberDto {
    const contribution = calcGroupStandardContribution(projectCount, opinionCount);
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      type: lower(row.type),
      contact: row.contact,
      phone: row.phone,
      sourceChannel: lower(row.sourceChannel),
      intentionStatus: lower(row.intentionStatus),
      participationRole: row.participationRole ? lower(row.participationRole) : null,
      note: row.note,
      projectIds,
      projects,
      projectCount,
      contribution: formatGroupStandardContribution(contribution, projectCount, opinionCount),
      ...(warnings.length ? { warnings } : {}),
      createdAt: isoDateTime(row.createdAt),
      updatedAt: isoDateTime(row.updatedAt),
    };
  }

  async listMembers(
    query: GroupStandardMemberListQuery,
    user: AuthUser,
  ): Promise<GroupStandardMemberListDto> {
    const where: Prisma.GroupStandardMemberWhereInput = {
      ...this.memberWhere(query),
      ...this.memberViewWhere(user),
    };
    const [rows, summary] = await Promise.all([
      this.prisma.client.groupStandardMember.findMany({ where }),
      this.memberStats(user),
    ]);
    const maps = await this.memberCountMaps(rows.map((row) => row.id));
    const items = rows.map((row) =>
      this.toMemberDto(
        row,
        maps.projectCount.get(row.id) ?? 0,
        maps.opinionCount.get(row.id) ?? 0,
        maps.projectIds.get(row.id) ?? [],
        maps.projects.get(row.id) ?? [],
      ),
    );
    const order = query.sortOrder === 'asc' ? 1 : -1;
    const field = query.sortBy ?? 'updatedAt';
    items.sort((a, b) => {
      switch (field) {
        case 'code':
          return a.code.localeCompare(b.code) * order;
        case 'name':
          return a.name.localeCompare(b.name, 'zh-CN') * order;
        case 'type':
          return a.type.localeCompare(b.type) * order;
        case 'sourceChannel':
          return a.sourceChannel.localeCompare(b.sourceChannel) * order;
        case 'intentionStatus':
          return a.intentionStatus.localeCompare(b.intentionStatus) * order;
        case 'contribution': {
          const av = a.contribution === '—' ? -1 : Number(a.contribution);
          const bv = b.contribution === '—' ? -1 : Number(b.contribution);
          return (av - bv) * order || a.name.localeCompare(b.name, 'zh-CN');
        }
        default:
          return a.updatedAt.localeCompare(b.updatedAt) * order;
      }
    });
    const start = (query.page - 1) * query.pageSize;
    const projectCountTotal = items.reduce((sum, item) => sum + item.projectCount, 0);
    return {
      total: items.length,
      items: items.slice(start, start + query.pageSize),
      summary: { ...summary, projectCountTotal },
    };
  }

  /** 参编单位关联项目的写范围：新增 / 解除关联都按 member:manage 数据范围校验 */
  private async assertProjectLinksInScope(
    projectIds: string[],
    user: AuthUser,
    scope: Scope,
  ): Promise<void> {
    if (projectIds.length === 0) return;
    const projects = await this.prisma.client.groupStandardProject.findMany({
      where: { id: { in: projectIds }, deletedAt: null },
      select: { id: true, ownerId: true },
    });
    if (projects.length !== new Set(projectIds).size) {
      throw problem(400, 'PROJECT_NOT_FOUND', '所属项目不存在');
    }
    assertRowInDataScope(
      user,
      scope,
      projects.map((project) => project.ownerId),
    );
  }

  private async syncMemberProjects(
    tx: Prisma.TransactionClient,
    memberId: string,
    projectIds: string[],
  ): Promise<void> {
    const unique = Array.from(new Set(projectIds));
    const existing = await tx.groupStandardProjectMember.findMany({
      where: { memberId },
      select: { id: true, projectId: true, deletedAt: true },
    });
    const existingMap = new Map(existing.map((row) => [row.projectId, row]));
    const keep = new Set(unique);
    const removeIds = existing
      .filter((row) => row.deletedAt === null && !keep.has(row.projectId))
      .map((row) => row.id);
    if (removeIds.length > 0) {
      await tx.groupStandardProjectMember.updateMany({
        where: { id: { in: removeIds } },
        data: { deletedAt: new Date() },
      });
    }
    for (const projectId of unique) {
      const row = existingMap.get(projectId);
      if (!row) {
        await tx.groupStandardProjectMember.create({
          data: { tenantId: currentTenantId(), projectId, memberId },
        });
      } else if (row.deletedAt) {
        await tx.groupStandardProjectMember.updateMany({
          where: { id: row.id },
          data: { deletedAt: null },
        });
      }
    }
  }

  /**
   * 参编单位没有独立归属字段：只要关联到范围内的项目即视为在范围内。
   * 维护范围 SELF / CUSTOM 且单位未关联任何范围内项目时拒绝。
   */
  private async assertMemberInScope(
    id: string,
    user: AuthUser,
    scope: Scope,
  ): Promise<void> {
    const member = await this.prisma.client.groupStandardMember.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        projectLinks: {
          where: { deletedAt: null, project: { deletedAt: null } },
          select: { project: { select: { ownerId: true } } },
        },
      },
    });
    if (!member) throw problem(404, 'NOT_FOUND', '参编单位不存在');
    assertRowInDataScope(
      user,
      scope,
      member.projectLinks.map((link) => link.project.ownerId),
    );
  }

  async createMember(
    input: GroupStandardMemberInput,
    user: AuthUser,
  ): Promise<GroupStandardMemberDto> {
    await this.assertProjectLinksInScope(input.projectIds, user, 'group_standard:member:manage');
    const duplicate = await this.prisma.client.groupStandardMember.count({
      where: { name: input.name, deletedAt: null },
    });
    const row = await this.withCodeRetry(async (tx) => {
      const code = await this.nextCode(tx, 'member');
      const created = await tx.groupStandardMember.create({
        data: {
          tenantId: currentTenantId(),
          code,
          name: input.name,
          type: dbEnum(input.type),
          contact: input.contact,
          phone: input.phone,
          sourceChannel: dbEnum(input.sourceChannel),
          intentionStatus: dbEnum(input.intentionStatus),
          participationRole: input.participationRole ? dbEnum(input.participationRole) : null,
          note: input.note,
        },
      });
      await this.syncMemberProjects(tx, created.id, input.projectIds);
      return created;
    });
    return this.toMemberDto(
      row,
      input.projectIds.length,
      0,
      input.projectIds,
      [],
      duplicate ? ['DUPLICATE_NAME'] : [],
    );
  }

  async updateMember(
    id: string,
    input: GroupStandardMemberInput,
    user: AuthUser,
  ): Promise<GroupStandardMemberDto> {
    await this.assertMemberInScope(id, user, 'group_standard:member:manage');
    const current = await this.prisma.client.groupStandardMember.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, intentionStatus: true },
    });
    if (!current) throw problem(404, 'NOT_FOUND', '参编单位不存在');
    if (current.intentionStatus === 'CONFIRMED' && input.intentionStatus !== 'confirmed') {
      const used = await this.prisma.client.groupStandardProjectMember.count({
        where: { memberId: id, deletedAt: null, project: { deletedAt: null } },
      });
      if (used > 0) {
        throw problem(409, 'MEMBER_IN_USE', '该单位已被项目选为最终参编单位，请先在项目中移除');
      }
    }
    // 关联项目的新增与解除都视为对范围的写操作；未变化的关联不重复校验。
    const currentLinks = await this.prisma.client.groupStandardProjectMember.findMany({
      where: { memberId: id, deletedAt: null, project: { deletedAt: null } },
      select: { projectId: true },
    });
    const currentIds = new Set(currentLinks.map((link) => link.projectId));
    const nextIds = new Set(input.projectIds);
    const changedIds = [...new Set([...currentIds, ...nextIds])].filter(
      (projectId) => currentIds.has(projectId) !== nextIds.has(projectId),
    );
    await this.assertProjectLinksInScope(
      changedIds,
      user,
      'group_standard:member:manage',
    );
    const duplicate = await this.prisma.client.groupStandardMember.count({
      where: { name: input.name, deletedAt: null, id: { not: id } },
    });
    const row = await this.prisma.client.$transaction(async (tx) => {
      const updated = await tx.groupStandardMember.updateMany({
        where: { id, deletedAt: null },
        data: {
          name: input.name,
          type: dbEnum(input.type),
          contact: input.contact,
          phone: input.phone,
          sourceChannel: dbEnum(input.sourceChannel),
          intentionStatus: dbEnum(input.intentionStatus),
          participationRole: input.participationRole ? dbEnum(input.participationRole) : null,
          note: input.note,
        },
      });
      if (updated.count === 0) throw problem(404, 'NOT_FOUND', '参编单位不存在');
      await this.syncMemberProjects(tx, id, input.projectIds);
      return tx.groupStandardMember.findFirstOrThrow({ where: { id } });
    });
    const maps = await this.memberCountMaps([id]);
    return this.toMemberDto(
      row,
      maps.projectCount.get(id) ?? 0,
      maps.opinionCount.get(id) ?? 0,
      maps.projectIds.get(id) ?? [],
      maps.projects.get(id) ?? [],
      duplicate ? ['DUPLICATE_NAME'] : [],
    );
  }

  async deleteMember(id: string, user: AuthUser): Promise<void> {
    await this.assertMemberInScope(id, user, 'group_standard:member:manage');
    const result = await this.prisma.client.$transaction(async (tx) => {
      const updated = await tx.groupStandardMember.updateMany({
        where: { id, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      if (updated.count === 0) return 0;
      await tx.groupStandardProjectMember.updateMany({
        where: { memberId: id, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      return updated.count;
    });
    if (result === 0) throw problem(404, 'NOT_FOUND', '参编单位不存在');
  }

  // ── 归口协会 ──────────────────────────────────────────

  async listAssociations(
    query: GroupStandardAssociationListQuery,
  ): Promise<GroupStandardAssociationListDto> {
    const where: Prisma.GroupStandardAssociationWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: dbEnum(query.status) } : {}),
      ...(query.keyword
        ? {
            OR: [
              { name: { contains: query.keyword, mode: 'insensitive' } },
              { associationCode: { contains: query.keyword, mode: 'insensitive' } },
              { code: { contains: query.keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, counts] = await Promise.all([
      this.prisma.client.groupStandardAssociation.findMany({ where }),
      this.prisma.client.groupStandardProject.groupBy({
        by: ['associationId'],
        where: { deletedAt: null, associationId: { not: null } },
        _count: { _all: true },
      }),
    ]);
    const countMap = new Map(counts.map((row) => [row.associationId!, row._count._all]));
    const items = rows.map(
      (row): GroupStandardAssociationDto => ({
        id: row.id,
        code: row.code,
        associationCode: row.associationCode,
        name: row.name,
        shortName: row.shortName,
        status: lower(row.status),
        sort: row.sort,
        note: row.note,
        projectCount: countMap.get(row.id) ?? 0,
        createdAt: isoDateTime(row.createdAt),
        updatedAt: isoDateTime(row.updatedAt),
      }),
    );
    const order = query.sortOrder === 'asc' ? 1 : -1;
    const field = query.sortBy ?? 'sort';
    items.sort((a, b) => {
      switch (field) {
        case 'code':
          return a.code.localeCompare(b.code) * order;
        case 'name':
          return a.name.localeCompare(b.name, 'zh-CN') * order;
        case 'status':
          return a.status.localeCompare(b.status) * order;
        case 'projectCount':
          return (a.projectCount - b.projectCount) * order || a.name.localeCompare(b.name, 'zh-CN');
        default:
          return (
            (a.sort - b.sort) * order ||
            a.name.localeCompare(b.name, 'zh-CN')
          );
      }
    });
    const start = (query.page - 1) * query.pageSize;
    const projectCountTotal = items.reduce((sum, item) => sum + item.projectCount, 0);
    return {
      total: items.length,
      items: items.slice(start, start + query.pageSize),
      summary: { projectCountTotal },
    };
  }

  async createAssociation(
    input: GroupStandardAssociationInput,
  ): Promise<GroupStandardAssociationDto> {
    try {
      const row = await this.withCodeRetry(async (tx) => {
        const code = await this.nextCode(tx, 'association');
        return tx.groupStandardAssociation.create({
          data: {
            tenantId: currentTenantId(),
            code,
            associationCode: input.associationCode ?? null,
            name: input.name,
            shortName: input.shortName,
            status: dbEnum(input.status ?? 'active'),
            sort: input.sort,
            note: input.note,
          },
        });
      });
      return {
        id: row.id,
        code: row.code,
        associationCode: row.associationCode,
        name: row.name,
        shortName: row.shortName,
        status: lower(row.status),
        sort: row.sort,
        note: row.note,
        projectCount: 0,
        createdAt: isoDateTime(row.createdAt),
        updatedAt: isoDateTime(row.updatedAt),
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw problem(409, 'ASSOCIATION_EXISTS', '协会全称或协会代码已存在');
      }
      throw error;
    }
  }

  async updateAssociation(
    id: string,
    input: GroupStandardAssociationInput,
  ): Promise<GroupStandardAssociationDto> {
    const current = await this.prisma.client.groupStandardAssociation.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, associationCode: true },
    });
    if (!current) throw problem(404, 'NOT_FOUND', '协会不存在');
    if ((input.associationCode ?? null) !== current.associationCode) {
      throw problem(400, 'ASSOCIATION_CODE_IMMUTABLE', '协会代码创建后不可修改');
    }
    try {
      const updated = await this.prisma.client.groupStandardAssociation.updateMany({
        where: { id, deletedAt: null },
        data: {
          name: input.name,
          shortName: input.shortName,
          status: dbEnum(input.status ?? 'active'),
          sort: input.sort,
          note: input.note,
        },
      });
      if (updated.count === 0) throw problem(404, 'NOT_FOUND', '协会不存在');
      const row = await this.prisma.client.groupStandardAssociation.findFirstOrThrow({
        where: { id },
      });
      const projectCount = await this.prisma.client.groupStandardProject.count({
        where: { associationId: id, deletedAt: null },
      });
      return {
        id: row.id,
        code: row.code,
        associationCode: row.associationCode,
        name: row.name,
        shortName: row.shortName,
        status: lower(row.status),
        sort: row.sort,
        note: row.note,
        projectCount,
        createdAt: isoDateTime(row.createdAt),
        updatedAt: isoDateTime(row.updatedAt),
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw problem(409, 'ASSOCIATION_EXISTS', '协会全称或协会代码已存在');
      }
      throw error;
    }
  }

  async setAssociationStatus(
    id: string,
    input: GroupStandardAssociationStatusInput,
  ): Promise<GroupStandardAssociationDto> {
    const result = await this.prisma.client.groupStandardAssociation.updateMany({
      where: { id, deletedAt: null },
      data: { status: dbEnum(input.status) },
    });
    if (result.count === 0) throw problem(404, 'NOT_FOUND', '协会不存在');
    const row = await this.prisma.client.groupStandardAssociation.findFirst({
      where: { id },
    });
    if (!row) throw problem(404, 'NOT_FOUND', '协会不存在');
    const projectCount = await this.prisma.client.groupStandardProject.count({
      where: { associationId: id, deletedAt: null },
    });
    return {
      id: row.id,
      code: row.code,
      associationCode: row.associationCode,
      name: row.name,
      shortName: row.shortName,
      status: lower(row.status),
      sort: row.sort,
      note: row.note,
      projectCount,
      createdAt: isoDateTime(row.createdAt),
      updatedAt: isoDateTime(row.updatedAt),
    };
  }
}
