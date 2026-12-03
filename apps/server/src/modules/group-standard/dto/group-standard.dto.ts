import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// 团标领域契约形状（ADR-006：由装饰器生成 OpenAPI）；运行时校验以 @mcc/shared 的 zod schema 为准。

// ── 请求体 ──────────────────────────────────────────────

export class GroupStandardTopicBodyDto {
  @ApiProperty({ type: String, description: '团标题目' }) name!: string;
  @ApiProperty({ type: String, description: '所属维度（接口值）' }) dimension!: string;
  @ApiProperty({ type: String, description: '主要内容' }) summary!: string;
  @ApiProperty({ type: String, description: '推荐原因' }) recommendation!: string;
  @ApiProperty({ type: String, enum: ['p0', 'p1', 'p2'], description: '优先级' }) priority!: string;
  @ApiPropertyOptional({ type: String, nullable: true, description: '拟申报协会 id，空 = 待定' })
  proposedAssociationId?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: '预计立项时间 YYYY-MM-DD' })
  expectedStartDate?: string | null;
  @ApiPropertyOptional({ type: String, description: '状态：researching / pending_review / on_hold' })
  status?: string;
  @ApiPropertyOptional({ type: String, description: '评审意见', default: '' })
  reviewNote?: string;
  @ApiProperty({ type: String, description: '跟进人账号 id（立项后成为项目负责人）' })
  ownerId!: string;
}

export class GroupStandardProjectBodyDto {
  @ApiProperty({ type: String, description: '团标题目' }) name!: string;
  @ApiProperty({ type: String, description: '所属维度（接口值）' }) dimension!: string;
  @ApiProperty({ type: String, description: '当前阶段（接口值）' }) stage!: string;
  @ApiProperty({ type: String, description: '负责人账号 id' }) ownerId!: string;
  @ApiPropertyOptional({ type: String, nullable: true, description: '所属协会 id，空 = 其他' })
  associationId?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: '标准编号；发布前可为空' })
  standardCode?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: '立项时间 YYYY-MM-DD' })
  filingDate?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: '意见截止日 YYYY-MM-DD' })
  opinionDeadline?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: '发布时间 YYYY-MM-DD' })
  publishDate?: string | null;
  @ApiPropertyOptional({ type: String, description: '项目简介', default: '' })
  summary?: string;
  @ApiProperty({ type: [String], description: '最终参编单位 id 列表' })
  memberIds!: string[];
}

export class GroupStandardOpinionBodyDto {
  @ApiProperty({ type: String, description: '所属项目 id' }) projectId!: string;
  @ApiProperty({ type: String, description: '提出单位 id' }) memberId!: string;
  @ApiProperty({ type: String, description: '联系人' }) contactName!: string;
  @ApiProperty({ type: String, description: '联系电话' }) contactPhone!: string;
  @ApiProperty({ type: String, description: '条款编号' }) clauseNo!: string;
  @ApiProperty({ type: String, description: '现稿内容' }) currentText!: string;
  @ApiProperty({ type: String, description: '修改建议' }) suggestion!: string;
  @ApiProperty({ type: String, description: '理由 / 依据' }) reason!: string;
  @ApiPropertyOptional({ type: String, nullable: true, description: '提交时间 YYYY-MM-DD' })
  submittedAt?: string | null;
}

export class GroupStandardOpinionUpdateBodyDto {
  @ApiProperty({ type: String, description: '提出单位 id' }) memberId!: string;
  @ApiProperty({ type: String, description: '联系人' }) contactName!: string;
  @ApiProperty({ type: String, description: '联系电话' }) contactPhone!: string;
  @ApiProperty({ type: String, description: '条款编号' }) clauseNo!: string;
  @ApiProperty({ type: String, description: '现稿内容' }) currentText!: string;
  @ApiProperty({ type: String, description: '修改建议' }) suggestion!: string;
  @ApiProperty({ type: String, description: '理由 / 依据' }) reason!: string;
  @ApiPropertyOptional({ type: String, nullable: true, description: '提交时间 YYYY-MM-DD' })
  submittedAt?: string | null;
}

export class GroupStandardOpinionHandleBodyDto {
  @ApiProperty({ type: String, enum: ['pending', 'accepted', 'partially_accepted', 'rejected'] })
  status!: string;
  @ApiPropertyOptional({ type: String, description: '处理说明', default: '' })
  responseNote?: string;
}

export class GroupStandardMemberBodyDto {
  @ApiProperty({ type: String, description: '单位名称' }) name!: string;
  @ApiProperty({ type: String, description: '单位类型：law_firm / university / legal / other' })
  type!: string;
  @ApiProperty({ type: String, description: '联系人 / 职务' }) contact!: string;
  @ApiProperty({ type: String, description: '联系电话' }) phone!: string;
  @ApiProperty({ type: String, description: '来源渠道：direct_invitation / self_application' })
  sourceChannel!: string;
  @ApiProperty({ type: String, description: '意向状态：communicating / confirmed / rejected' })
  intentionStatus!: string;
  @ApiPropertyOptional({ type: String, nullable: true, description: '参与角色：drafting / opinion' })
  participationRole?: string | null;
  @ApiPropertyOptional({ type: String, description: '备注', default: '' }) note?: string;
  @ApiPropertyOptional({ type: [String], description: '所属项目 id 列表', default: [] })
  projectIds?: string[];
}

export class GroupStandardAssociationBodyDto {
  @ApiPropertyOptional({ type: String, nullable: true, description: '协会代码（2–8 位大写字母 / 数字）' })
  associationCode?: string | null;
  @ApiProperty({ type: String, description: '协会全称' }) name!: string;
  @ApiPropertyOptional({ type: String, description: '简称', default: '' }) shortName?: string;
  @ApiPropertyOptional({ type: String, enum: ['active', 'inactive'], description: '状态' })
  status?: string;
  @ApiPropertyOptional({ type: Number, description: '排序', default: 0 }) sort?: number;
  @ApiPropertyOptional({ type: String, description: '备注', default: '' }) note?: string;
}

export class GroupStandardAssociationStatusBodyDto {
  @ApiProperty({ type: String, enum: ['active', 'inactive'], description: '状态' })
  status!: string;
}

// ── 响应体 ──────────────────────────────────────────────

export class GroupStandardTopicDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) code!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String }) dimension!: string;
  @ApiProperty({ type: String }) summary!: string;
  @ApiProperty({ type: String }) recommendation!: string;
  @ApiProperty({ type: String }) priority!: string;
  @ApiProperty({ type: String }) status!: string;
  @ApiProperty({ type: String }) reviewNote!: string;
  @ApiProperty({ type: String }) ownerId!: string;
  @ApiProperty({ type: String }) ownerName!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) proposedAssociationId!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) proposedAssociationName!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) proposedAssociationStatus!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) expectedStartDate!: string | null;
  @ApiProperty({ type: String }) createdAt!: string;
  @ApiProperty({ type: String }) updatedAt!: string;
}

export class GroupStandardTopicStatsDto {
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: Number }) researching!: number;
  @ApiProperty({ type: Number }) pendingReview!: number;
  @ApiProperty({ type: Number }) onHold!: number;
}

export class GroupStandardTopicListDto {
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: () => [GroupStandardTopicDto] }) items!: GroupStandardTopicDto[];
  @ApiProperty({ type: () => GroupStandardTopicStatsDto }) summary!: GroupStandardTopicStatsDto;
}

export class GroupStandardProjectMemberDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String }) type!: string;
  @ApiProperty({ type: String }) intentionStatus!: string;
}

export class GroupStandardDocumentDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) category!: string;
  @ApiProperty({ type: String }) fileName!: string;
  @ApiProperty({ type: Number }) fileSize!: number;
  @ApiProperty({ type: String }) mimeType!: string;
  @ApiProperty({ type: String }) uploadedById!: string;
  @ApiProperty({ type: String }) uploadedByName!: string;
  @ApiProperty({ type: String }) createdAt!: string;
}

export class GroupStandardProjectDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) code!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String }) dimension!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) associationId!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) associationName!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) associationStatus!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) standardCode!: string | null;
  @ApiProperty({ type: String }) ownerId!: string;
  @ApiProperty({ type: String }) ownerName!: string;
  @ApiProperty({ type: String }) stage!: string;
  @ApiProperty({ type: String }) stageChangedAt!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) filingDate!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) opinionDeadline!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) publishDate!: string | null;
  @ApiProperty({ type: String }) summary!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) sourceTopicId!: string | null;
  @ApiProperty({ type: Number }) memberCount!: number;
  @ApiProperty({ type: () => [GroupStandardProjectMemberDto] }) members!: GroupStandardProjectMemberDto[];
  @ApiProperty({ type: () => [GroupStandardDocumentDto] }) documents!: GroupStandardDocumentDto[];
  @ApiProperty({ type: Number }) opinionCount!: number;
  @ApiProperty({ type: String }) createdAt!: string;
  @ApiProperty({ type: String }) updatedAt!: string;
}

export class GroupStandardProjectStatsDto {
  @ApiProperty({ type: Number, description: '当前筛选下参编单位数合计' })
  memberCountTotal!: number;
}

export class GroupStandardProjectListDto {
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: () => [GroupStandardProjectDto] }) items!: GroupStandardProjectDto[];
  @ApiProperty({ type: () => GroupStandardProjectStatsDto }) summary!: GroupStandardProjectStatsDto;
}

export class GroupStandardStandardCodeSuggestionDto {
  @ApiProperty({ type: String, description: '建议标准编号；无建议时为空字符串' })
  suggestion!: string;
}

export class GroupStandardImportErrorDto {
  @ApiProperty({ type: Number }) row!: number;
  @ApiProperty({ type: String }) message!: string;
}

export class GroupStandardImportResultDto {
  @ApiProperty({ type: Number }) success!: number;
  @ApiProperty({ type: Number }) skipped!: number;
  @ApiProperty({ type: Number }) failed!: number;
  @ApiProperty({ type: () => [GroupStandardImportErrorDto] }) errors!: GroupStandardImportErrorDto[];
}

export class GroupStandardOpinionDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) code!: string;
  @ApiProperty({ type: String }) projectId!: string;
  @ApiProperty({ type: String }) projectName!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) associationName!: string | null;
  @ApiProperty({ type: String }) memberId!: string;
  @ApiProperty({ type: String }) memberName!: string;
  @ApiProperty({ type: String }) contactName!: string;
  @ApiProperty({ type: String }) contactPhone!: string;
  @ApiProperty({ type: String }) clauseNo!: string;
  @ApiProperty({ type: String }) currentText!: string;
  @ApiProperty({ type: String }) suggestion!: string;
  @ApiProperty({ type: String }) reason!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) submittedAt!: string | null;
  @ApiProperty({ type: String }) status!: string;
  @ApiProperty({ type: String }) responseNote!: string;
  @ApiProperty({ type: String }) createdAt!: string;
  @ApiProperty({ type: String }) updatedAt!: string;
}

export class GroupStandardOpinionStatsDto {
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: Number }) pending!: number;
  @ApiProperty({ type: Number }) accepted!: number;
  @ApiProperty({ type: Number }) partiallyAccepted!: number;
  @ApiProperty({ type: Number }) rejected!: number;
}

export class GroupStandardOpinionListDto {
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: () => [GroupStandardOpinionDto] }) items!: GroupStandardOpinionDto[];
  @ApiProperty({ type: () => GroupStandardOpinionStatsDto }) summary!: GroupStandardOpinionStatsDto;
}

export class GroupStandardMemberProjectDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) name!: string;
}

export class GroupStandardMemberDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) code!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String }) type!: string;
  @ApiProperty({ type: String }) contact!: string;
  @ApiProperty({ type: String }) phone!: string;
  @ApiProperty({ type: String }) sourceChannel!: string;
  @ApiProperty({ type: String }) intentionStatus!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) participationRole!: string | null;
  @ApiProperty({ type: String }) note!: string;
  @ApiProperty({ type: [String] }) projectIds!: string[];
  @ApiProperty({ type: () => [GroupStandardMemberProjectDto] }) projects!: GroupStandardMemberProjectDto[];
  @ApiProperty({ type: Number }) projectCount!: number;
  @ApiProperty({ type: String, description: '贡献度；0 项目 0 意见为「—」' }) contribution!: string;
  @ApiPropertyOptional({ type: [String] }) warnings?: string[];
  @ApiProperty({ type: String }) createdAt!: string;
  @ApiProperty({ type: String }) updatedAt!: string;
}

export class GroupStandardMemberTypeStatDto {
  @ApiProperty({ type: String }) type!: string;
  @ApiProperty({ type: Number }) count!: number;
  @ApiProperty({ type: Number }) percentage!: number;
}

export class GroupStandardMemberStatsDto {
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: () => [GroupStandardMemberTypeStatDto] }) typeDistribution!: GroupStandardMemberTypeStatDto[];
  @ApiProperty({ type: Number, description: '当前筛选下所属项目数合计' })
  projectCountTotal!: number;
}

export class GroupStandardMemberListDto {
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: () => [GroupStandardMemberDto] }) items!: GroupStandardMemberDto[];
  @ApiProperty({ type: () => GroupStandardMemberStatsDto }) summary!: GroupStandardMemberStatsDto;
}

export class GroupStandardAssociationDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) code!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) associationCode!: string | null;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String }) shortName!: string;
  @ApiProperty({ type: String }) status!: string;
  @ApiProperty({ type: Number }) sort!: number;
  @ApiProperty({ type: String }) note!: string;
  @ApiProperty({ type: Number }) projectCount!: number;
  @ApiProperty({ type: String }) createdAt!: string;
  @ApiProperty({ type: String }) updatedAt!: string;
}

export class GroupStandardAssociationStatsDto {
  @ApiProperty({ type: Number, description: '当前筛选下关联项目数合计' })
  projectCountTotal!: number;
}

export class GroupStandardAssociationListDto {
  @ApiProperty({ type: Number }) total!: number;
  @ApiProperty({ type: () => [GroupStandardAssociationDto] }) items!: GroupStandardAssociationDto[];
  @ApiProperty({ type: () => GroupStandardAssociationStatsDto })
  summary!: GroupStandardAssociationStatsDto;
}

export class GroupStandardDashboardMetricDto {
  @ApiProperty({ type: Number }) published!: number;
  @ApiProperty({ type: Number }) established!: number;
  @ApiProperty({ type: Number }) reserveTopics!: number;
  @ApiProperty({ type: Number }) memberCount!: number;
}

export class GroupStandardStageCountDto {
  @ApiProperty({ type: String }) stage!: string;
  @ApiProperty({ type: Number }) count!: number;
}

export class GroupStandardAssociationDistributionDto {
  @ApiPropertyOptional({ type: String, nullable: true }) associationId!: string | null;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: Number }) count!: number;
  @ApiProperty({ type: Number }) percentage!: number;
}

export class GroupStandardTopMemberDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String }) type!: string;
  @ApiProperty({ type: Number }) score!: number;
}

export class GroupStandardMemberTypeDistributionDto {
  @ApiProperty({ type: String }) type!: string;
  @ApiProperty({ type: Number }) count!: number;
  @ApiProperty({ type: Number }) percentage!: number;
}

export class GroupStandardRecentActivityDto {
  @ApiProperty({ type: String }) projectId!: string;
  @ApiProperty({ type: String }) projectName!: string;
  @ApiProperty({ type: String }) stage!: string;
  @ApiProperty({ type: String }) stageLabel!: string;
  @ApiProperty({ type: String }) changedAt!: string;
}

export class GroupStandardDashboardDto {
  @ApiProperty({ type: () => GroupStandardDashboardMetricDto }) metrics!: GroupStandardDashboardMetricDto;
  @ApiProperty({ type: () => [GroupStandardStageCountDto] }) stageDistribution!: GroupStandardStageCountDto[];
  @ApiProperty({ type: () => [GroupStandardAssociationDistributionDto] })
  associationDistribution!: GroupStandardAssociationDistributionDto[];
  @ApiProperty({ type: () => [GroupStandardTopMemberDto] }) topMembers!: GroupStandardTopMemberDto[];
  @ApiProperty({ type: () => [GroupStandardMemberTypeDistributionDto] })
  memberTypeDistribution!: GroupStandardMemberTypeDistributionDto[];
  @ApiProperty({ type: () => [GroupStandardRecentActivityDto] })
  recentActivities!: GroupStandardRecentActivityDto[];
}
