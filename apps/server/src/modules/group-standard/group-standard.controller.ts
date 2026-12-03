import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  groupStandardAssociationInputSchema,
  groupStandardAssociationListQuerySchema,
  groupStandardAssociationStatusInputSchema,
  groupStandardMemberInputSchema,
  groupStandardMemberListQuerySchema,
  groupStandardOpinionHandleSchema,
  groupStandardOpinionInputSchema,
  groupStandardOpinionListQuerySchema,
  groupStandardOpinionUpdateSchema,
  groupStandardProjectListQuerySchema,
  groupStandardProjectUpdateSchema,
  groupStandardStandardCodeQuerySchema,
  groupStandardTopicInputSchema,
  groupStandardTopicListQuerySchema,
  groupStandardTopicUpdateSchema,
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
} from '@mcc/shared';
import { AuditAction } from '../../common/decorators/audit-action.decorator.js';
import { CurrentUser, type AuthUser } from '../../common/decorators/current-user.decorator.js';
import { RequireModule } from '../../common/decorators/require-module.decorator.js';
import { RequireScopes } from '../../common/decorators/require-scopes.decorator.js';
import { withIdempotency } from '../../common/idempotency.js';
import { RedisService } from '../../common/redis.service.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import {
  GroupStandardAssociationBodyDto,
  GroupStandardAssociationDto,
  GroupStandardAssociationListDto,
  GroupStandardAssociationStatusBodyDto,
  GroupStandardDashboardDto,
  GroupStandardDocumentDto,
  GroupStandardImportResultDto,
  GroupStandardMemberBodyDto,
  GroupStandardMemberDto,
  GroupStandardMemberListDto,
  GroupStandardOpinionBodyDto,
  GroupStandardOpinionDto,
  GroupStandardOpinionHandleBodyDto,
  GroupStandardOpinionListDto,
  GroupStandardOpinionUpdateBodyDto,
  GroupStandardProjectBodyDto,
  GroupStandardProjectDto,
  GroupStandardProjectListDto,
  GroupStandardStandardCodeSuggestionDto,
  GroupStandardTopicBodyDto,
  GroupStandardTopicDto,
  GroupStandardTopicListDto,
} from './dto/group-standard.dto.js';
import { GroupStandardService, type UploadedFileLike } from './group-standard.service.js';

@ApiTags('group-standard')
@Controller('group-standard')
@RequireModule('group_standard')
export class GroupStandardController {
  constructor(
    private readonly service: GroupStandardService,
    private readonly redis: RedisService,
  ) {}

  @Get('dashboard')
  @RequireScopes('group_standard:dashboard:view')
  @ApiOperation({ summary: '团标数据看板（实时聚合本领域数据）' })
  @ApiOkResponse({ type: GroupStandardDashboardDto })
  dashboard(@CurrentUser() user: AuthUser): Promise<GroupStandardDashboardDto> {
    return this.service.dashboard(user);
  }

  // ── 选题 ──────────────────────────────────────────────

  @Get('topics')
  @RequireScopes('group_standard:topic:view')
  @ApiOperation({ summary: '选题列表（含已转项目，可按状态筛选）' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  @ApiQuery({ name: 'dimension', required: false, type: String })
  @ApiQuery({ name: 'associationId', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'sortBy', required: false, type: String })
  @ApiQuery({ name: 'sortOrder', required: false, type: String })
  @ApiOkResponse({ type: GroupStandardTopicListDto })
  listTopics(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(groupStandardTopicListQuerySchema))
    query: GroupStandardTopicListQuery,
  ): Promise<GroupStandardTopicListDto> {
    return this.service.listTopics(query, user);
  }

  @Get('topics/:id')
  @RequireScopes('group_standard:topic:view')
  @ApiOperation({ summary: '选题详情' })
  @ApiOkResponse({ type: GroupStandardTopicDto })
  async getTopic(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.getTopic(id, user);
  }

  @Post('topics')
  @RequireScopes('group_standard:topic:view', 'group_standard:topic:manage')
  @AuditAction({ domain: 'group_standard', action: 'topic.create', label: '新增选题', objectType: 'group_standard_topic' })
  @HttpCode(201)
  @ApiOperation({ summary: '新增选题' })
  @ApiBody({ type: GroupStandardTopicBodyDto })
  @ApiCreatedResponse({ type: GroupStandardTopicDto })
  createTopic(
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(groupStandardTopicInputSchema)) body: GroupStandardTopicInput,
  ) {
    return withIdempotency(this.redis, user.userId, 'group-standard-topics', idempotencyKey, () =>
      this.service.createTopic(body, user),
    );
  }

  @Put('topics/:id')
  @RequireScopes('group_standard:topic:view', 'group_standard:topic:manage')
  @AuditAction({ domain: 'group_standard', action: 'topic.update', label: '编辑选题', objectType: 'group_standard_topic' })
  @ApiOperation({ summary: '编辑选题' })
  @ApiBody({ type: GroupStandardTopicBodyDto })
  @ApiOkResponse({ type: GroupStandardTopicDto })
  updateTopic(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(groupStandardTopicUpdateSchema)) body: GroupStandardTopicUpdateInput,
  ) {
    return this.service.updateTopic(id, body, user);
  }

  @Delete('topics/:id')
  @RequireScopes('group_standard:topic:view', 'group_standard:topic:manage')
  @AuditAction({ domain: 'group_standard', action: 'topic.delete', label: '删除选题', objectType: 'group_standard_topic' })
  @HttpCode(204)
  @ApiOperation({ summary: '删除选题（软删除；已转项目不可删）' })
  async deleteTopic(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.service.deleteTopic(id, user);
  }

  @Post('topics/:id/approve')
  @RequireScopes('group_standard:topic:view', 'group_standard:topic:approve')
  @AuditAction({ domain: 'group_standard', action: 'topic.approve', label: '批准选题立项', objectType: 'group_standard_topic' })
  @HttpCode(200)
  @ApiOperation({ summary: '批准立项（事务内生成项目）' })
  @ApiOkResponse({ type: GroupStandardProjectDto })
  approveTopic(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.approveTopic(id, user);
  }

  // ── 项目 ──────────────────────────────────────────────

  @Get('projects')
  @RequireScopes('group_standard:project:view')
  @ApiOperation({ summary: '项目列表' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  @ApiQuery({ name: 'dimension', required: false, type: String })
  @ApiQuery({ name: 'associationId', required: false, type: String })
  @ApiQuery({ name: 'stage', required: false, type: String })
  @ApiQuery({ name: 'memberId', required: false, type: String })
  @ApiQuery({ name: 'ownerId', required: false, type: String })
  @ApiQuery({ name: 'sortBy', required: false, type: String })
  @ApiQuery({ name: 'sortOrder', required: false, type: String })
  @ApiOkResponse({ type: GroupStandardProjectListDto })
  listProjects(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(groupStandardProjectListQuerySchema))
    query: GroupStandardProjectListQuery,
  ): Promise<GroupStandardProjectListDto> {
    return this.service.listProjects(query, user);
  }

  @Get('projects/standard-code-suggestion')
  @RequireScopes('group_standard:project:view')
  @ApiOperation({ summary: '标准编号建议' })
  @ApiQuery({ name: 'associationId', required: false, type: String })
  @ApiQuery({ name: 'year', required: false, type: Number })
  @ApiOkResponse({ type: GroupStandardStandardCodeSuggestionDto })
  standardCodeSuggestion(
    @Query(new ZodValidationPipe(groupStandardStandardCodeQuerySchema))
    query: GroupStandardStandardCodeQuery,
  ): Promise<GroupStandardStandardCodeSuggestionDto> {
    return this.service.standardCodeSuggestion(query);
  }

  @Get('projects/import-template')
  @RequireScopes('group_standard:project:view', 'group_standard:project:import')
  @ApiOperation({ summary: '下载项目导入模板' })
  async projectImportTemplate(@Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const buffer = await this.service.projectImportTemplate();
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="group-standard-projects-template.xlsx"',
    });
    return new StreamableFile(buffer);
  }

  @Post('projects/import')
  @RequireScopes('group_standard:project:view', 'group_standard:project:import')
  @AuditAction({ domain: 'group_standard', action: 'project.import', label: '导入项目', objectType: 'group_standard_project' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOkResponse({ type: GroupStandardImportResultDto })
  async importProjects(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: UploadedFileLike | undefined,
  ) {
    if (!file) {
      throw new Error('请选择导入文件');
    }
    return this.service.importProjects(file.buffer, user);
  }

  @Get('projects/export')
  @RequireScopes('group_standard:project:view', 'group_standard:project:export')
  @AuditAction({ domain: 'group_standard', action: 'project.export', label: '导出项目', objectType: 'group_standard_project' })
  @ApiOperation({ summary: '导出项目（当前筛选 / 全部）' })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  @ApiQuery({ name: 'dimension', required: false, type: String })
  @ApiQuery({ name: 'associationId', required: false, type: String })
  @ApiQuery({ name: 'stage', required: false, type: String })
  @ApiQuery({ name: 'memberId', required: false, type: String })
  @ApiQuery({ name: 'ownerId', required: false, type: String })
  @ApiQuery({ name: 'range', required: false, enum: ['filtered', 'all'] })
  async exportProjects(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(groupStandardProjectListQuerySchema))
    query: GroupStandardProjectListQuery,
    @Query('range') range: 'filtered' | 'all' = 'filtered',
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const buffer = await this.service.exportProjects(query, range, user);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="group-standard-projects.xlsx"',
    });
    return new StreamableFile(buffer);
  }

  @Get('projects/:id/opinions')
  @RequireScopes('group_standard:opinion:view')
  @ApiOperation({ summary: '项目内意见列表' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  @ApiQuery({ name: 'associationId', required: false, type: String })
  @ApiQuery({ name: 'memberId', required: false, type: String })
  @ApiQuery({ name: 'clauseNo', required: false, type: String })
  @ApiQuery({ name: 'submittedFrom', required: false, type: String })
  @ApiQuery({ name: 'submittedTo', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'sortBy', required: false, type: String })
  @ApiQuery({ name: 'sortOrder', required: false, type: String })
  @ApiOkResponse({ type: GroupStandardOpinionListDto })
  listProjectOpinions(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(groupStandardOpinionListQuerySchema))
    query: GroupStandardOpinionListQuery,
  ): Promise<GroupStandardOpinionListDto> {
    return this.service.listOpinions({ ...query, projectId: id }, user);
  }

  @Get('projects/:id')
  @RequireScopes('group_standard:project:view')
  @ApiOperation({ summary: '项目详情' })
  @ApiOkResponse({ type: GroupStandardProjectDto })
  getProject(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.getProject(id, user);
  }

  @Put('projects/:id')
  @RequireScopes('group_standard:project:view', 'group_standard:project:manage')
  @AuditAction({ domain: 'group_standard', action: 'project.update', label: '编辑项目', objectType: 'group_standard_project' })
  @ApiOperation({ summary: '编辑项目（按数据范围配置校验）' })
  @ApiBody({ type: GroupStandardProjectBodyDto })
  @ApiOkResponse({ type: GroupStandardProjectDto })
  updateProject(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(groupStandardProjectUpdateSchema)) body: GroupStandardProjectUpdateInput,
  ) {
    return this.service.updateProject(id, body, user);
  }

  // ── 附件 ──────────────────────────────────────────────

  @Post('projects/:id/documents')
  @RequireScopes('group_standard:project:view', 'group_standard:document:upload')
  @AuditAction({ domain: 'group_standard', action: 'document.upload', label: '上传项目附件', objectType: 'group_standard_document' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        category: { type: 'string' },
      },
    },
  })
  async uploadDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: UploadedFileLike | undefined,
    @Body('category') category: string | undefined,
    @CurrentUser() user: AuthUser,
  ): Promise<GroupStandardDocumentDto> {
    if (!file) throw new Error('请选择文件');
    return this.service.uploadDocument(id, category ?? 'project_material', file, user);
  }

  @Get('documents/:id/download')
  @RequireScopes('group_standard:project:view')
  @ApiOperation({ summary: '下载 / 预览项目附件' })
  async downloadDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const doc = await this.service.documentForDownload(id, user);
    const { createReadStream } = await import('node:fs');
    res.set({
      'Content-Type': doc.mimeType,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
    });
    return new StreamableFile(createReadStream(doc.absolutePath));
  }

  @Delete('documents/:id')
  @RequireScopes('group_standard:project:view', 'group_standard:document:delete')
  @AuditAction({ domain: 'group_standard', action: 'document.delete', label: '删除项目附件', objectType: 'group_standard_document' })
  @HttpCode(204)
  @ApiOperation({ summary: '删除附件（按数据范围配置校验）' })
  async deleteDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.service.deleteDocument(id, user);
  }

  // ── 意见 ──────────────────────────────────────────────

  @Get('opinions')
  @RequireScopes('group_standard:opinion:view')
  @ApiOperation({ summary: '意见全局列表' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  @ApiQuery({ name: 'projectId', required: false, type: String })
  @ApiQuery({ name: 'associationId', required: false, type: String })
  @ApiQuery({ name: 'memberId', required: false, type: String })
  @ApiQuery({ name: 'clauseNo', required: false, type: String })
  @ApiQuery({ name: 'submittedFrom', required: false, type: String })
  @ApiQuery({ name: 'submittedTo', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'sortBy', required: false, type: String })
  @ApiQuery({ name: 'sortOrder', required: false, type: String })
  @ApiOkResponse({ type: GroupStandardOpinionListDto })
  listOpinions(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(groupStandardOpinionListQuerySchema))
    query: GroupStandardOpinionListQuery,
  ): Promise<GroupStandardOpinionListDto> {
    return this.service.listOpinions(query, user);
  }

  @Get('opinions/import-template')
  @RequireScopes('group_standard:opinion:view', 'group_standard:opinion:import')
  @ApiOperation({ summary: '下载意见导入模板' })
  async opinionImportTemplate(@Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const buffer = await this.service.opinionImportTemplate();
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="group-standard-opinions-template.xlsx"',
    });
    return new StreamableFile(buffer);
  }

  @Post('opinions/import')
  @RequireScopes('group_standard:opinion:view', 'group_standard:opinion:import')
  @AuditAction({ domain: 'group_standard', action: 'opinion.import', label: '导入意见', objectType: 'group_standard_opinion' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOkResponse({ type: GroupStandardImportResultDto })
  async importOpinions(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: UploadedFileLike | undefined,
  ) {
    if (!file) throw new Error('请选择导入文件');
    return this.service.importOpinions(file.buffer, user);
  }

  @Get('opinions/export')
  @RequireScopes('group_standard:opinion:view', 'group_standard:opinion:export')
  @AuditAction({ domain: 'group_standard', action: 'opinion.export', label: '导出意见', objectType: 'group_standard_opinion' })
  @ApiOperation({ summary: '导出意见（当前筛选 / 全部）' })
  @ApiQuery({ name: 'projectId', required: false, type: String })
  @ApiQuery({ name: 'associationId', required: false, type: String })
  @ApiQuery({ name: 'memberId', required: false, type: String })
  @ApiQuery({ name: 'clauseNo', required: false, type: String })
  @ApiQuery({ name: 'submittedFrom', required: false, type: String })
  @ApiQuery({ name: 'submittedTo', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'range', required: false, enum: ['filtered', 'all'] })
  async exportOpinions(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(groupStandardOpinionListQuerySchema))
    query: GroupStandardOpinionListQuery,
    @Query('range') range: 'filtered' | 'all' = 'filtered',
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const buffer = await this.service.exportOpinions(query, range, user);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="group-standard-opinions.xlsx"',
    });
    return new StreamableFile(buffer);
  }

  @Get('opinions/:id')
  @RequireScopes('group_standard:opinion:view')
  @ApiOperation({ summary: '意见详情' })
  @ApiOkResponse({ type: GroupStandardOpinionDto })
  getOpinion(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.getOpinion(id, user);
  }

  @Post('opinions')
  @RequireScopes('group_standard:opinion:view', 'group_standard:opinion:manage')
  @AuditAction({ domain: 'group_standard', action: 'opinion.create', label: '新增意见', objectType: 'group_standard_opinion' })
  @HttpCode(201)
  @ApiOperation({ summary: '新增意见（内部代录）' })
  @ApiBody({ type: GroupStandardOpinionBodyDto })
  @ApiCreatedResponse({ type: GroupStandardOpinionDto })
  createOpinion(
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(groupStandardOpinionInputSchema)) body: GroupStandardOpinionInput,
  ) {
    return withIdempotency(this.redis, user.userId, 'group-standard-opinions', idempotencyKey, () =>
      this.service.createOpinion(body, user),
    );
  }

  @Put('opinions/:id')
  @RequireScopes('group_standard:opinion:view', 'group_standard:opinion:manage')
  @AuditAction({ domain: 'group_standard', action: 'opinion.update', label: '编辑意见', objectType: 'group_standard_opinion' })
  @ApiOperation({ summary: '编辑意见字段' })
  @ApiBody({ type: GroupStandardOpinionUpdateBodyDto })
  @ApiOkResponse({ type: GroupStandardOpinionDto })
  updateOpinion(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(groupStandardOpinionUpdateSchema)) body: GroupStandardOpinionUpdateInput,
  ) {
    return this.service.updateOpinion(id, body, user);
  }

  @Patch('opinions/:id/handle')
  @RequireScopes('group_standard:opinion:view', 'group_standard:opinion:manage')
  @AuditAction({ domain: 'group_standard', action: 'opinion.handle', label: '处理意见', objectType: 'group_standard_opinion' })
  @ApiOperation({ summary: '保存处理状态与处理说明' })
  @ApiBody({ type: GroupStandardOpinionHandleBodyDto })
  @ApiOkResponse({ type: GroupStandardOpinionDto })
  handleOpinion(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(groupStandardOpinionHandleSchema)) body: GroupStandardOpinionHandleInput,
  ) {
    return this.service.handleOpinion(id, body, user);
  }

  @Delete('opinions/:id')
  @RequireScopes('group_standard:opinion:view', 'group_standard:opinion:manage')
  @AuditAction({ domain: 'group_standard', action: 'opinion.delete', label: '删除意见', objectType: 'group_standard_opinion' })
  @HttpCode(204)
  @ApiOperation({ summary: '删除意见（软删除）' })
  async deleteOpinion(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.service.deleteOpinion(id, user);
  }

  // ── 参编单位 ──────────────────────────────────────────

  @Get('members')
  @RequireScopes('group_standard:member:view')
  @ApiOperation({ summary: '参编单位列表' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  @ApiQuery({ name: 'type', required: false, type: String })
  @ApiQuery({ name: 'sourceChannel', required: false, type: String })
  @ApiQuery({ name: 'intentionStatus', required: false, type: String })
  @ApiQuery({ name: 'sortBy', required: false, type: String })
  @ApiQuery({ name: 'sortOrder', required: false, type: String })
  @ApiOkResponse({ type: GroupStandardMemberListDto })
  listMembers(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(groupStandardMemberListQuerySchema))
    query: GroupStandardMemberListQuery,
  ): Promise<GroupStandardMemberListDto> {
    return this.service.listMembers(query, user);
  }

  @Get('members/export')
  @RequireScopes('group_standard:member:view', 'group_standard:member:export')
  @AuditAction({ domain: 'group_standard', action: 'member.export', label: '导出参编单位', objectType: 'group_standard_member' })
  @ApiOperation({ summary: '导出参编单位（当前筛选 / 全部）' })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  @ApiQuery({ name: 'type', required: false, type: String })
  @ApiQuery({ name: 'sourceChannel', required: false, type: String })
  @ApiQuery({ name: 'intentionStatus', required: false, type: String })
  @ApiQuery({ name: 'range', required: false, enum: ['filtered', 'all'] })
  async exportMembers(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(groupStandardMemberListQuerySchema))
    query: GroupStandardMemberListQuery,
    @Query('range') range: 'filtered' | 'all' = 'filtered',
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const buffer = await this.service.exportMembers(query, range, user);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="group-standard-members.xlsx"',
    });
    return new StreamableFile(buffer);
  }

  @Post('members')
  @RequireScopes('group_standard:member:view', 'group_standard:member:manage')
  @AuditAction({ domain: 'group_standard', action: 'member.create', label: '新增参编单位', objectType: 'group_standard_member' })
  @HttpCode(201)
  @ApiOperation({ summary: '新增参编单位' })
  @ApiBody({ type: GroupStandardMemberBodyDto })
  @ApiCreatedResponse({ type: GroupStandardMemberDto })
  createMember(
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(groupStandardMemberInputSchema)) body: GroupStandardMemberInput,
  ) {
    return withIdempotency(this.redis, user.userId, 'group-standard-members', idempotencyKey, () =>
      this.service.createMember(body, user),
    );
  }

  @Put('members/:id')
  @RequireScopes('group_standard:member:view', 'group_standard:member:manage')
  @AuditAction({ domain: 'group_standard', action: 'member.update', label: '编辑参编单位', objectType: 'group_standard_member' })
  @ApiOperation({ summary: '编辑参编单位' })
  @ApiBody({ type: GroupStandardMemberBodyDto })
  @ApiOkResponse({ type: GroupStandardMemberDto })
  updateMember(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(groupStandardMemberInputSchema)) body: GroupStandardMemberInput,
  ) {
    return this.service.updateMember(id, body, user);
  }

  @Delete('members/:id')
  @RequireScopes('group_standard:member:view', 'group_standard:member:manage')
  @AuditAction({ domain: 'group_standard', action: 'member.delete', label: '删除参编单位', objectType: 'group_standard_member' })
  @HttpCode(204)
  @ApiOperation({ summary: '删除参编单位（软删除并解除项目关联）' })
  async deleteMember(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.service.deleteMember(id, user);
  }

  // ── 归口协会 ──────────────────────────────────────────

  @Get('associations')
  @RequireScopes('group_standard:association:view')
  @ApiOperation({ summary: '归口协会列表' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  @ApiQuery({ name: 'keyword', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'sortBy', required: false, type: String })
  @ApiQuery({ name: 'sortOrder', required: false, type: String })
  @ApiOkResponse({ type: GroupStandardAssociationListDto })
  listAssociations(
    @Query(new ZodValidationPipe(groupStandardAssociationListQuerySchema))
    query: GroupStandardAssociationListQuery,
  ): Promise<GroupStandardAssociationListDto> {
    return this.service.listAssociations(query);
  }

  @Post('associations')
  @RequireScopes('group_standard:association:view', 'group_standard:association:manage')
  @AuditAction({ domain: 'group_standard', action: 'association.create', label: '新增归口协会', objectType: 'group_standard_association' })
  @HttpCode(201)
  @ApiOperation({ summary: '新增归口协会' })
  @ApiBody({ type: GroupStandardAssociationBodyDto })
  @ApiCreatedResponse({ type: GroupStandardAssociationDto })
  createAssociation(
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(groupStandardAssociationInputSchema)) body: GroupStandardAssociationInput,
  ) {
    return withIdempotency(this.redis, user.userId, 'group-standard-associations', idempotencyKey, () =>
      this.service.createAssociation(body),
    );
  }

  @Put('associations/:id')
  @RequireScopes('group_standard:association:view', 'group_standard:association:manage')
  @AuditAction({ domain: 'group_standard', action: 'association.update', label: '编辑归口协会', objectType: 'group_standard_association' })
  @ApiOperation({ summary: '编辑归口协会（协会代码只读）' })
  @ApiBody({ type: GroupStandardAssociationBodyDto })
  @ApiOkResponse({ type: GroupStandardAssociationDto })
  updateAssociation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(groupStandardAssociationInputSchema)) body: GroupStandardAssociationInput,
  ) {
    return this.service.updateAssociation(id, body);
  }

  @Patch('associations/:id/status')
  @RequireScopes('group_standard:association:view', 'group_standard:association:manage')
  @AuditAction({ domain: 'group_standard', action: 'association.status', label: '切换归口协会状态', objectType: 'group_standard_association' })
  @ApiOperation({ summary: '停用 / 启用归口协会' })
  @ApiBody({ type: GroupStandardAssociationStatusBodyDto })
  @ApiOkResponse({ type: GroupStandardAssociationDto })
  setAssociationStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(groupStandardAssociationStatusInputSchema))
    body: GroupStandardAssociationStatusInput,
  ) {
    return this.service.setAssociationStatus(id, body);
  }
}
