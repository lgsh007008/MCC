import { z } from 'zod';
import { dateStringSchema } from './date.schemas';
import { paginationQuerySchema } from './pagination.schemas';

// 团标领域边界校验（design/团标.md §4）：前后端共用；数据库枚举值在服务端映射为大写。

export const groupStandardDimensionSchema = z.enum([
  'business_scenario_evaluation',
  'agent_evaluation',
  'industry_application_guide',
  'data_knowledge_system',
  'ethics_governance',
]);
export type GroupStandardDimension = z.infer<typeof groupStandardDimensionSchema>;

export const groupStandardPrioritySchema = z.enum(['p0', 'p1', 'p2']);
export type GroupStandardPriority = z.infer<typeof groupStandardPrioritySchema>;

export const groupStandardTopicStatusSchema = z.enum([
  'researching',
  'pending_review',
  'on_hold',
]);
export type GroupStandardTopicStatus = z.infer<typeof groupStandardTopicStatusSchema>;

// 列表筛选允许查看已转项目；创建 / 编辑状态仍只接受前三个值。
export const groupStandardTopicStatusFilterSchema = z.enum([
  'researching',
  'pending_review',
  'on_hold',
  'converted',
]);
export type GroupStandardTopicStatusFilter = z.infer<typeof groupStandardTopicStatusFilterSchema>;

export const groupStandardStageSchema = z.enum([
  'topic_planning',
  'direct_invitation',
  'drafting',
  'filing_review',
  'public_invitation',
  'opinion_collection',
  'submission_review',
  'published',
]);
export type GroupStandardStage = z.infer<typeof groupStandardStageSchema>;

export const groupStandardOpinionStatusSchema = z.enum([
  'pending',
  'accepted',
  'partially_accepted',
  'rejected',
]);
export type GroupStandardOpinionStatus = z.infer<typeof groupStandardOpinionStatusSchema>;

export const groupStandardMemberTypeSchema = z.enum([
  'law_firm',
  'university',
  'legal',
  'other',
]);
export type GroupStandardMemberType = z.infer<typeof groupStandardMemberTypeSchema>;

export const groupStandardMemberSourceSchema = z.enum([
  'direct_invitation',
  'self_application',
]);
export type GroupStandardMemberSource = z.infer<typeof groupStandardMemberSourceSchema>;

export const groupStandardMemberIntentionSchema = z.enum([
  'communicating',
  'confirmed',
  'rejected',
]);
export type GroupStandardMemberIntention = z.infer<typeof groupStandardMemberIntentionSchema>;

export const groupStandardMemberRoleSchema = z.enum(['drafting', 'opinion']);
export type GroupStandardMemberRole = z.infer<typeof groupStandardMemberRoleSchema>;

export const groupStandardAssociationStatusSchema = z.enum(['active', 'inactive']);
export type GroupStandardAssociationStatus = z.infer<
  typeof groupStandardAssociationStatusSchema
>;

export const groupStandardDocumentCategorySchema = z.enum([
  'project_material',
  'filing_material',
  'opinion_material',
  'opinion_summary',
  'other',
]);
export type GroupStandardDocumentCategory = z.infer<
  typeof groupStandardDocumentCategorySchema
>;

const phoneSchema = z
  .string()
  .trim()
  .regex(/^[0-9+\-\s]{7,20}$/, '联系电话须为 7–20 位数字，可含 +、-、空格');

const uuidNullable = z.string().uuid().nullable().optional();
const dateNullable = dateStringSchema('日期').nullable().optional();

// ── 选题 ────────────────────────────────────────────────

export const groupStandardTopicInputSchema = z.object({
  name: z.string().trim().min(1, '团标题目必填').max(200, '团标题目最多 200 字'),
  dimension: groupStandardDimensionSchema,
  summary: z.string().trim().min(1, '主要内容必填').max(2000, '主要内容最多 2000 字'),
  recommendation: z.string().trim().min(1, '推荐原因必填').max(2000, '推荐原因最多 2000 字'),
  priority: groupStandardPrioritySchema,
  proposedAssociationId: uuidNullable,
  expectedStartDate: dateNullable,
  status: groupStandardTopicStatusSchema.optional(),
  reviewNote: z.string().trim().max(1000, '评审意见最多 1000 字').default(''),
  ownerId: z.string().uuid('跟进人必填'),
});
export type GroupStandardTopicInput = z.infer<typeof groupStandardTopicInputSchema>;

export const groupStandardTopicUpdateSchema = groupStandardTopicInputSchema;
export type GroupStandardTopicUpdateInput = z.infer<typeof groupStandardTopicUpdateSchema>;

export const groupStandardTopicListQuerySchema = paginationQuerySchema.extend({
  keyword: z.string().trim().max(200).optional(),
  dimension: groupStandardDimensionSchema.optional(),
  associationId: z.string().uuid().optional(),
  status: groupStandardTopicStatusFilterSchema.optional(),
  sortBy: z
    .enum(['code', 'name', 'dimension', 'priority', 'associationName', 'expectedStartDate', 'status', 'updatedAt'])
    .optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});
export type GroupStandardTopicListQuery = z.infer<typeof groupStandardTopicListQuerySchema>;

// ── 项目 ────────────────────────────────────────────────

export const groupStandardProjectUpdateSchema = z.object({
  name: z.string().trim().min(1, '团标题目必填').max(200, '团标题目最多 200 字'),
  dimension: groupStandardDimensionSchema,
  associationId: uuidNullable,
  standardCode: z.string().trim().max(50, '标准编号最多 50 字').nullable().optional(),
  stage: groupStandardStageSchema,
  ownerId: z.string().uuid('负责人必填'),
  filingDate: dateNullable,
  opinionDeadline: dateNullable,
  publishDate: dateNullable,
  summary: z.string().trim().max(2000, '项目简介最多 2000 字').default(''),
  memberIds: z.array(z.string().uuid()).max(500, '参编单位最多 500 家').default([]),
});
export type GroupStandardProjectUpdateInput = z.infer<
  typeof groupStandardProjectUpdateSchema
>;

export const groupStandardProjectListQuerySchema = paginationQuerySchema.extend({
  keyword: z.string().trim().max(200).optional(),
  dimension: groupStandardDimensionSchema.optional(),
  associationId: z.string().uuid().optional(),
  stage: groupStandardStageSchema.optional(),
  memberId: z.string().uuid().optional(),
  ownerId: z.string().uuid().optional(),
  sortBy: z
    .enum(['name', 'dimension', 'associationName', 'stage', 'filingDate', 'opinionDeadline', 'publishDate', 'updatedAt'])
    .optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});
export type GroupStandardProjectListQuery = z.infer<
  typeof groupStandardProjectListQuerySchema
>;

export const groupStandardStandardCodeQuerySchema = z.object({
  associationId: z.string().uuid().optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});
export type GroupStandardStandardCodeQuery = z.infer<
  typeof groupStandardStandardCodeQuerySchema
>;

// ── 意见 ────────────────────────────────────────────────

const opinionFieldsSchema = z.object({
  memberId: z.string().uuid('提出单位必填'),
  contactName: z.string().trim().min(1, '联系人必填').max(50, '联系人最多 50 字'),
  contactPhone: phoneSchema,
  clauseNo: z.string().trim().min(1, '条款编号必填').max(50, '条款编号最多 50 字'),
  currentText: z.string().trim().min(1, '现稿内容必填').max(2000, '现稿内容最多 2000 字'),
  suggestion: z.string().trim().min(1, '修改建议必填').max(2000, '修改建议最多 2000 字'),
  reason: z.string().trim().min(1, '理由 / 依据必填').max(2000, '理由 / 依据最多 2000 字'),
  submittedAt: dateNullable,
});

export const groupStandardOpinionInputSchema = opinionFieldsSchema.extend({
  projectId: z.string().uuid('所属项目必填'),
});
export type GroupStandardOpinionInput = z.infer<typeof groupStandardOpinionInputSchema>;

export const groupStandardOpinionUpdateSchema = opinionFieldsSchema;
export type GroupStandardOpinionUpdateInput = z.infer<
  typeof groupStandardOpinionUpdateSchema
>;

export const groupStandardOpinionHandleSchema = z.object({
  status: groupStandardOpinionStatusSchema,
  responseNote: z.string().trim().max(2000, '处理说明最多 2000 字').default(''),
});
export type GroupStandardOpinionHandleInput = z.infer<
  typeof groupStandardOpinionHandleSchema
>;

export const groupStandardOpinionListQuerySchema = paginationQuerySchema.extend({
  projectId: z.string().uuid().optional(),
  associationId: z.string().uuid().optional(),
  memberId: z.string().uuid().optional(),
  clauseNo: z.string().trim().max(50).optional(),
  submittedFrom: dateStringSchema('提交开始日期').optional(),
  submittedTo: dateStringSchema('提交结束日期').optional(),
  status: groupStandardOpinionStatusSchema.optional(),
  sortBy: z
    .enum(['code', 'projectName', 'memberName', 'clauseNo', 'submittedAt', 'status'])
    .optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});
export type GroupStandardOpinionListQuery = z.infer<
  typeof groupStandardOpinionListQuerySchema
>;

// ── 参编单位 ────────────────────────────────────────────

export const groupStandardMemberInputSchema = z.object({
  name: z.string().trim().min(1, '单位名称必填').max(200, '单位名称最多 200 字'),
  type: groupStandardMemberTypeSchema,
  contact: z.string().trim().min(1, '联系人 / 职务必填').max(50, '联系人 / 职务最多 50 字'),
  phone: phoneSchema,
  sourceChannel: groupStandardMemberSourceSchema,
  intentionStatus: groupStandardMemberIntentionSchema,
  participationRole: groupStandardMemberRoleSchema.nullable().optional(),
  note: z.string().trim().max(500, '备注最多 500 字').default(''),
  projectIds: z.array(z.string().uuid()).max(500, '所属项目最多 500 个').default([]),
});
export type GroupStandardMemberInput = z.infer<typeof groupStandardMemberInputSchema>;

export const groupStandardMemberListQuerySchema = paginationQuerySchema.extend({
  keyword: z.string().trim().max(200).optional(),
  type: groupStandardMemberTypeSchema.optional(),
  sourceChannel: groupStandardMemberSourceSchema.optional(),
  intentionStatus: groupStandardMemberIntentionSchema.optional(),
  sortBy: z
    .enum(['code', 'name', 'type', 'sourceChannel', 'intentionStatus', 'contribution', 'updatedAt'])
    .optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});
export type GroupStandardMemberListQuery = z.infer<
  typeof groupStandardMemberListQuerySchema
>;

// ── 归口协会 ────────────────────────────────────────────

export const groupStandardAssociationCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Z0-9]{2,8}$/, '协会代码须为 2–8 位大写字母或数字');

export const groupStandardAssociationInputSchema = z.object({
  associationCode: groupStandardAssociationCodeSchema.nullable().optional(),
  name: z.string().trim().min(1, '协会全称必填').max(100, '协会全称最多 100 字'),
  shortName: z.string().trim().max(30, '简称最多 30 字').default(''),
  status: groupStandardAssociationStatusSchema.optional(),
  sort: z.number().int().min(0).max(99999).default(0),
  note: z.string().trim().max(500, '备注最多 500 字').default(''),
});
export type GroupStandardAssociationInput = z.infer<
  typeof groupStandardAssociationInputSchema
>;

export const groupStandardAssociationUpdateSchema = groupStandardAssociationInputSchema;
export type GroupStandardAssociationUpdateInput = z.infer<
  typeof groupStandardAssociationUpdateSchema
>;

export const groupStandardAssociationStatusInputSchema = z.object({
  status: groupStandardAssociationStatusSchema,
});
export type GroupStandardAssociationStatusInput = z.infer<
  typeof groupStandardAssociationStatusInputSchema
>;

export const groupStandardAssociationListQuerySchema = paginationQuerySchema.extend({
  keyword: z.string().trim().max(100).optional(),
  status: groupStandardAssociationStatusSchema.optional(),
  sortBy: z
    .enum(['code', 'name', 'status', 'projectCount', 'sort'])
    .optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});
export type GroupStandardAssociationListQuery = z.infer<
  typeof groupStandardAssociationListQuerySchema
>;
