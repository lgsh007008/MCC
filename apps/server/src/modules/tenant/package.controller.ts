import { Body, Controller, Get, Headers, Param, Patch, Post, Put } from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  packageCreateSchema,
  packageStatusInputSchema,
  packageUpdateSchema,
  type PackageCreateInput,
  type PackageStatusInput,
  type PackageUpdateInput,
} from '@mcc/shared';
import type { PlatformAuthUser } from '../../common/decorators/current-user.decorator.js';
import { CurrentPlatformUser } from '../../common/decorators/current-user.decorator.js';
import { PlatformAuditAction } from '../../common/decorators/platform-audit-action.decorator.js';
import { RequirePlatformScopes } from '../../common/decorators/require-platform-scopes.decorator.js';
import { withIdempotency } from '../../common/idempotency.js';
import { RedisService } from '../../common/redis.service.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import {
  PackageCreateBodyDto,
  PackageDto,
  PackageListDto,
  PackageStatusBodyDto,
  PackageUpdateBodyDto,
} from './dto/package.dto.js';
import { TenantService } from './tenant.service.js';

// 行业包管理接口（design/租户.md §6.5）：包不可删除，只可停用；
// 成员由代码注册表反推，接口只读下发，不接收成员编辑。
@ApiTags('ops-packages')
@Controller('ops/packages')
export class PackageController {
  constructor(
    private readonly tenantService: TenantService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  @RequirePlatformScopes('platform:tenant:view')
  @ApiOperation({ summary: '行业包列表（含代码注册表反推的成员模块）' })
  @ApiOkResponse({ type: PackageListDto })
  list(): Promise<PackageListDto> {
    return this.tenantService.listPackages();
  }

  @Post()
  @RequirePlatformScopes('platform:tenant:manage')
  @PlatformAuditAction({ domain: 'package', action: 'create-package', label: '新建行业包', objectType: 'industry_package' })
  @ApiOperation({ summary: '新建行业包（包标识须已在代码注册表中声明成员模块）；重复提交防抖：Idempotency-Key' })
  @ApiBody({ type: PackageCreateBodyDto })
  @ApiCreatedResponse({ type: PackageDto })
  create(
    @CurrentPlatformUser() user: PlatformAuthUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(packageCreateSchema)) body: PackageCreateInput,
  ): Promise<PackageDto> {
    return withIdempotency(this.redis, user.userId, 'ops-packages', idempotencyKey, () =>
      this.tenantService.createPackage(body),
    );
  }

  @Put(':id')
  @RequirePlatformScopes('platform:tenant:manage')
  @PlatformAuditAction({ domain: 'package', action: 'update-package', label: '编辑行业包', objectType: 'industry_package' })
  @ApiOperation({ summary: '更新行业包名称与备注（成员只读）' })
  @ApiBody({ type: PackageUpdateBodyDto })
  @ApiOkResponse({ type: PackageDto })
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(packageUpdateSchema)) body: PackageUpdateInput,
  ): Promise<PackageDto> {
    return this.tenantService.updatePackage(id, body);
  }

  @Patch(':id/status')
  @RequirePlatformScopes('platform:tenant:manage')
  @PlatformAuditAction({ domain: 'package', action: 'change-package-status', label: '启停用行业包', objectType: 'industry_package' })
  @ApiOperation({ summary: '停用 / 启用行业包；停用只影响新安装，已安装扩展不变' })
  @ApiBody({ type: PackageStatusBodyDto })
  @ApiOkResponse({ type: PackageDto })
  setStatus(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(packageStatusInputSchema)) body: PackageStatusInput,
  ): Promise<PackageDto> {
    return this.tenantService.setPackageStatus(id, body);
  }
}
