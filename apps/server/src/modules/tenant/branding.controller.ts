import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import type { IncomingHttpHeaders } from 'node:http';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  tenantBrandingUpdateSchema,
  type PublicTenantBranding,
  type TenantBrandingUpdateInput,
  type TenantBrandingView,
} from '@mcc/shared';
import { PlatformAuditAction } from '../../common/decorators/platform-audit-action.decorator.js';
import { resolveRequestHost } from '../../common/request-host.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { RequirePlatformScopes } from '../../common/decorators/require-platform-scopes.decorator.js';
import { currentTenantId } from '../../common/prisma-tenant.extension.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import {
  PublicTenantBrandingDto,
  PublicTenantHostDto,
  TenantBrandingAssetDto,
  TenantBrandingDto,
  TenantBrandingUpdateBodyDto,
  TenantSubdomainCheckDto,
} from './dto/branding.dto.js';
import {
  TenantBrandingService,
  type BrandingAssetKind,
  type UploadedBrandingAsset,
} from './branding.service.js';

// 租户子域与品牌（R-租户-006 / design/租户.md §6.7）：
// 运营配置 + 子域可用性校验 + 公开品牌接口（@Public，按 Host 解析）。

@ApiTags('ops-tenants')
@Controller('ops/tenants')
export class TenantBrandingController {
  constructor(private readonly branding: TenantBrandingService) {}

  @Get(':id/branding')
  @RequirePlatformScopes('platform:tenant:view')
  @ApiOperation({ summary: '读取租户子域与品牌配置（未配置时按租户名称与中性样式回退）' })
  @ApiOkResponse({ type: TenantBrandingDto })
  get(@Param('id') id: string): Promise<TenantBrandingView> {
    return this.branding.getBranding(id);
  }

  @Put(':id/branding')
  @RequirePlatformScopes('platform:tenant:manage')
  @PlatformAuditAction({
    domain: 'tenant',
    action: 'update-branding',
    label: '保存租户品牌',
    objectType: 'tenant_branding',
  })
  @ApiOperation({ summary: '保存租户子域与品牌配置（前缀格式 / 保留词 / 唯一性校验）' })
  @ApiBody({ type: TenantBrandingUpdateBodyDto })
  @ApiOkResponse({ type: TenantBrandingDto })
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(tenantBrandingUpdateSchema)) body: TenantBrandingUpdateInput,
  ): Promise<TenantBrandingView> {
    return this.branding.updateBranding(id, body);
  }

  @Post(':id/branding/assets')
  @RequirePlatformScopes('platform:tenant:manage')
  @PlatformAuditAction({
    domain: 'tenant',
    action: 'upload-branding-asset',
    label: '上传租户品牌图片',
    objectType: 'tenant_branding',
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: '上传 logo / 右栏图片（PNG / JPG / WebP；校验类型与大小）' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['logo', 'right-panel'] },
        file: { type: 'string', format: 'binary' },
      },
      required: ['kind', 'file'],
    },
  })
  @ApiOkResponse({ type: TenantBrandingAssetDto })
  uploadAsset(
    @Param('id') id: string,
    @Body() body: { kind?: string },
    @UploadedFile() file: UploadedBrandingAsset | undefined,
  ): Promise<TenantBrandingAssetDto> {
    return this.branding.uploadAsset(id, body.kind as BrandingAssetKind, file);
  }
}

@ApiTags('ops-tenants')
@Controller('ops/tenant-subdomains')
export class TenantSubdomainController {
  constructor(private readonly branding: TenantBrandingService) {}

  @Get('check')
  @RequirePlatformScopes('platform:tenant:view')
  @ApiOperation({ summary: '子域前缀可用性校验（格式、保留词、唯一性）' })
  @ApiQuery({ name: 'subdomain', required: true, type: String, description: '待校验前缀' })
  @ApiOkResponse({ type: TenantSubdomainCheckDto })
  check(@Query('subdomain') subdomain: string | undefined): Promise<TenantSubdomainCheckDto> {
    return this.branding.checkSubdomain(subdomain ?? '');
  }
}

// 登录态读取「当前租户」品牌（R-租户-006 白标）：后台壳按 logo / 显示名渲染，不再固定平台品牌。
@ApiTags('tenant')
@Controller('tenant')
export class TenantSelfBrandingController {
  constructor(private readonly branding: TenantBrandingService) {}

  @Get('branding')
  @ApiOperation({ summary: '当前登录租户的品牌（显示名 / logo / 子域）' })
  @ApiOkResponse({ type: TenantBrandingDto })
  get(): Promise<TenantBrandingView> {
    return this.branding.getBranding(currentTenantId());
  }
}

@ApiTags('public')
@Controller('public')
export class PublicTenantBrandingController {
  constructor(private readonly branding: TenantBrandingService) {}

  @Public()
  @Get('tenant-branding')
  @ApiOperation({
    summary: '公开：按请求 Host 返回租户品牌与加入入口状态（不含内部字段）',
    security: [],
  })
  @ApiOkResponse({ type: PublicTenantBrandingDto })
  get(@Headers() headers: IncomingHttpHeaders): Promise<PublicTenantBranding> {
    return this.branding.getPublicBranding(resolveRequestHost(headers));
  }

  @Public()
  @Get('tenant-host')
  @ApiOperation({
    summary: '公开：判断当前 Host 是否为租户子域及租户是否启用（供登录页中性提示）',
    security: [],
  })
  @ApiOkResponse({ type: PublicTenantHostDto })
  host(@Headers() headers: IncomingHttpHeaders): Promise<PublicTenantHostDto> {
    return this.branding.getHostContext(resolveRequestHost(headers));
  }
}
