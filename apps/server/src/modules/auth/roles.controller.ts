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
} from '@nestjs/common';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  roleCloneSchema,
  roleCreateSchema,
  roleStatusSchema,
  roleUpdateSchema,
  type RoleCloneInput,
  type RoleCreateInput,
  type RoleStatusInput,
  type RoleUpdateInput,
} from '@mcc/shared';
import { AuditAction } from '../../common/decorators/audit-action.decorator.js';
import { CurrentUser, type AuthUser } from '../../common/decorators/current-user.decorator.js';
import { RequireScopes } from '../../common/decorators/require-scopes.decorator.js';
import { withIdempotency } from '../../common/idempotency.js';
import { RedisService } from '../../common/redis.service.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import {
  RoleCloneBodyDto,
  RoleCreateBodyDto,
  RoleDto,
  RoleListDto,
  RoleStatusBodyDto,
  RoleUpdateBodyDto,
} from './dto/role.dto.js';
import { RolesService } from './roles.service.js';

// 角色管理接口清单（design/账号与权限.md §3）：全部要求 account:manage。
// 系统 ADMIN 不可编辑 / 删除，只能查看 / 复制；自定义角色不能包含 account:manage。
@ApiTags('roles')
@Controller('roles')
@RequireScopes('account:manage')
export class RolesController {
  constructor(
    private readonly rolesService: RolesService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  @ApiOperation({ summary: '角色列表：系统 ADMIN + 本租户自定义角色（含已分配人数）' })
  @ApiOkResponse({ type: RoleListDto })
  list(): Promise<RoleListDto> {
    return this.rolesService.list();
  }

  @Post()
  @AuditAction({
    domain: 'auth',
    action: 'create-role',
    label: '新建角色',
    objectType: 'role',
    payloadKeys: ['code', 'name', 'isActive', 'scopes', 'dataScopes'],
  })
  @HttpCode(201)
  @ApiOperation({ summary: '新建自定义角色（权限不含 account:manage；code 创建后不可改）' })
  @ApiBody({ type: RoleCreateBodyDto })
  @ApiCreatedResponse({ type: RoleDto })
  async create(
    @CurrentUser() user: AuthUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(roleCreateSchema)) body: RoleCreateInput,
  ): Promise<RoleDto> {
    return withIdempotency(this.redis, user.userId, 'roles', idempotencyKey, () =>
      this.rolesService.create(body),
    );
  }

  @Put(':id')
  @AuditAction({
    domain: 'auth',
    action: 'update-role',
    label: '编辑角色',
    objectType: 'role',
    payloadKeys: ['name', 'isActive', 'scopes', 'dataScopes'],
  })
  @ApiOperation({ summary: '编辑自定义角色；系统 ADMIN 返回 403；code 不可改' })
  @ApiBody({ type: RoleUpdateBodyDto })
  @ApiOkResponse({ type: RoleDto })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(roleUpdateSchema)) body: RoleUpdateInput,
  ): Promise<RoleDto> {
    return this.rolesService.update(id, body);
  }

  @Patch(':id/status')
  @AuditAction({
    domain: 'auth',
    action: 'change-role-status',
    label: '启用/停用角色',
    objectType: 'role',
    payloadKeys: ['isActive'],
  })
  @ApiOperation({ summary: '启用 / 停用自定义角色；系统 ADMIN 返回 403' })
  @ApiBody({ type: RoleStatusBodyDto })
  @ApiOkResponse({ type: RoleDto })
  setStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(roleStatusSchema)) body: RoleStatusInput,
  ): Promise<RoleDto> {
    return this.rolesService.setStatus(id, body.isActive);
  }

  @Delete(':id')
  @AuditAction({ domain: 'auth', action: 'delete-role', label: '删除角色', objectType: 'role' })
  @HttpCode(204)
  @ApiOperation({ summary: '软删除自定义角色；已分配用户或系统 ADMIN 时拒绝' })
  @ApiNoContentResponse()
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.rolesService.remove(id);
  }

  @Post(':id/clone')
  @AuditAction({
    domain: 'auth',
    action: 'clone-role',
    label: '复制角色',
    objectType: 'role',
    payloadKeys: ['code', 'name'],
  })
  @HttpCode(201)
  @ApiOperation({ summary: '复制系统 / 自定义角色为新的自定义角色' })
  @ApiBody({ type: RoleCloneBodyDto })
  @ApiCreatedResponse({ type: RoleDto })
  clone(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(roleCloneSchema)) body: RoleCloneInput,
  ): Promise<RoleDto> {
    return this.rolesService.clone(id, body);
  }
}
