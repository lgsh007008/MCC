import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  packagingExportEventSchema,
  packagingListQuerySchema,
  packagingProjectInputSchema,
  type PackagingExportEventInput,
  type PackagingListQuery,
  type PackagingProjectInput,
} from '@mcc/shared';
import { AuditAction } from '../../common/decorators/audit-action.decorator.js';
import { CurrentUser, type AuthUser } from '../../common/decorators/current-user.decorator.js';
import { RequireModule } from '../../common/decorators/require-module.decorator.js';
import { RequireScopes } from '../../common/decorators/require-scopes.decorator.js';
import { withIdempotency } from '../../common/idempotency.js';
import { RedisService } from '../../common/redis.service.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import {
  PackagingExportEventBodyDto,
  PackagingMaterialDto,
  PackagingOutputEventDto,
  PackagingProjectBodyDto,
  PackagingProjectDto,
  PackagingProjectListDto,
  PackagingTemplateDto,
} from './dto/packaging.dto.js';
import { PackagingService } from './packaging.service.js';

// 接口清单与路径见 design/包装设计.md §7；契约由装饰器代码生成（ADR-006）。
@ApiTags('packaging')
@Controller('packaging')
@RequireModule('packaging')
export class PackagingController {
  constructor(
    private readonly packagingService: PackagingService,
    private readonly redis: RedisService,
  ) {}

  @Get('projects')
  @RequireScopes('packaging:view')
  @ApiOperation({ summary: '包装方案列表：关键字 / 单元类型筛选 + 分页' })
  @ApiQuery({ name: 'keyword', required: false, type: String, description: '方案名称 / 编号 / 客户名称模糊' })
  @ApiQuery({
    name: 'unitType',
    required: false,
    enum: ['PALLET', 'CRATE', 'SKID', 'FRAME', 'DIVIDER', 'DUNNAGE', 'STEEL_STRAP', 'EXPAK'],
    type: String,
    description: '单元类型',
  })
  @ApiQuery({ name: 'page', required: false, type: Number, description: '页码，默认 1' })
  @ApiQuery({ name: 'pageSize', required: false, type: Number, description: '每页条数，默认 20（最大 100）' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'], type: String, description: '更新时间排序，默认 desc' })
  @ApiOkResponse({ type: PackagingProjectListDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(packagingListQuerySchema)) query: PackagingListQuery,
  ): Promise<PackagingProjectListDto> {
    return this.packagingService.list(query, user);
  }

  @Get('projects/:id')
  @RequireScopes('packaging:view')
  @ApiOperation({ summary: '包装方案详情（含单元与构件）' })
  @ApiOkResponse({ type: PackagingProjectDto })
  detail(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PackagingProjectDto> {
    return this.packagingService.detail(id, user);
  }

  @Post('projects')
  @RequireScopes('packaging:manage')
  @AuditAction({ domain: 'packaging', action: 'create', label: '新建包装方案', objectType: 'packaging-project' })
  @HttpCode(201)
  @ApiOperation({ summary: '新建包装方案（PD 编号自动生成）' })
  @ApiBody({ type: PackagingProjectBodyDto })
  @ApiCreatedResponse({ type: PackagingProjectDto })
  async create(
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(packagingProjectInputSchema)) body: PackagingProjectInput,
  ): Promise<PackagingProjectDto> {
    return withIdempotency(this.redis, user.userId, 'packaging-projects', idempotencyKey, () =>
      this.packagingService.create(body, user),
    );
  }

  @Put('projects/:id')
  @RequireScopes('packaging:manage')
  @AuditAction({ domain: 'packaging', action: 'update', label: '编辑包装方案', objectType: 'packaging-project' })
  @ApiOperation({ summary: '更新包装方案、单元与构件（整单提交，服务端重算合计）' })
  @ApiBody({ type: PackagingProjectBodyDto })
  @ApiOkResponse({ type: PackagingProjectDto })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(packagingProjectInputSchema)) body: PackagingProjectInput,
  ): Promise<PackagingProjectDto> {
    return this.packagingService.update(id, body, user);
  }

  @Post('projects/:id/duplicate')
  @RequireScopes('packaging:manage')
  @AuditAction({ domain: 'packaging', action: 'duplicate', label: '复制包装方案', objectType: 'packaging-project' })
  @HttpCode(201)
  @ApiOperation({ summary: '复制包装方案（生成新编号）' })
  @ApiCreatedResponse({ type: PackagingProjectDto })
  duplicate(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PackagingProjectDto> {
    return this.packagingService.duplicate(id, user);
  }

  @Post('projects/:id/print-events')
  @RequireScopes('packaging:view')
  @AuditAction({
    domain: 'packaging',
    action: 'print',
    label: '打印包装方案报告',
    objectType: 'packaging-project',
  })
  @HttpCode(200)
  @ApiOperation({ summary: '记录包装方案报告打印审计（无业务副作用）' })
  @ApiOkResponse({ type: PackagingOutputEventDto })
  async recordPrint(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PackagingOutputEventDto> {
    const code = await this.packagingService.codeOf(id, user);
    return { id, code };
  }

  @Post('projects/:id/export-events')
  @RequireScopes('packaging:view')
  @AuditAction({
    domain: 'packaging',
    action: 'export',
    label: '导出包装方案',
    objectType: 'packaging-project',
    payloadKeys: ['format', 'view', 'unitCode'],
  })
  @HttpCode(200)
  @ApiOperation({ summary: '记录包装方案导出审计（无业务副作用）' })
  @ApiBody({ type: PackagingExportEventBodyDto })
  @ApiOkResponse({ type: PackagingOutputEventDto })
  async recordExport(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(packagingExportEventSchema)) _body: PackagingExportEventInput,
  ): Promise<PackagingOutputEventDto> {
    const code = await this.packagingService.codeOf(id, user);
    return { id, code };
  }

  @Delete('projects/:id')
  @RequireScopes('packaging:manage')
  @AuditAction({ domain: 'packaging', action: 'delete', label: '删除包装方案', objectType: 'packaging-project' })
  @HttpCode(204)
  @ApiOperation({ summary: '删除包装方案（软删除，编号不回收）' })
  @ApiNoContentResponse({ description: '已删除' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.packagingService.remove(id, user);
  }

  @Get('templates')
  @RequireScopes('packaging:view')
  @ApiOperation({ summary: '包装设计模板目录（首次读取落预置）' })
  @ApiQuery({
    name: 'unitType',
    required: false,
    enum: ['PALLET', 'CRATE', 'SKID', 'FRAME', 'DIVIDER', 'DUNNAGE', 'STEEL_STRAP', 'EXPAK'],
    type: String,
    description: '按单元类型筛选',
  })
  @ApiOkResponse({ type: [PackagingTemplateDto] })
  templates(@Query('unitType') unitType?: string): Promise<PackagingTemplateDto[]> {
    return this.packagingService.listTemplates(unitType);
  }

  @Get('materials')
  @RequireScopes('packaging:view')
  @ApiOperation({ summary: '包装材料目录（只读）' })
  @ApiOkResponse({ type: [PackagingMaterialDto] })
  materials(): Promise<PackagingMaterialDto[]> {
    return this.packagingService.listMaterials();
  }
}
