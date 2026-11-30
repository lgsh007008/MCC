import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { inviteCreateSchema, type InviteCreateInput } from '@mcc/shared';
import { AuditAction } from '../../common/decorators/audit-action.decorator.js';
import { CurrentUser, type AuthUser } from '../../common/decorators/current-user.decorator.js';
import { RequireScopes } from '../../common/decorators/require-scopes.decorator.js';
import { resolveRequestHost, resolveRequestProto } from '../../common/request-host.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import {
  TenantInviteCreateBodyDto,
  TenantInviteCreatedDto,
  TenantInviteListDto,
} from './dto/invite.dto.js';
import { InviteService } from './invite.service.js';

// 员工邀请管理（R-账号与权限-007）：仅 account:manage；不返回 token 明文。
// 邀请链接按「当前访问站点」的路径生成（主站 / 子域均可），不写死子域地址。
const requestOrigin = (req: Request): string => {
  const host = resolveRequestHost(req.headers) ?? '';
  return host ? `${resolveRequestProto(req.headers)}://${host}` : '';
};

@ApiTags('users')
@Controller('users/invites')
@RequireScopes('account:manage')
export class InviteController {
  constructor(private readonly invites: InviteService) {}

  @Get()
  @ApiOperation({ summary: '本租户邀请列表（角色、创建人、过期时间、状态、已用 / 上限）' })
  @ApiOkResponse({ type: TenantInviteListDto })
  async list(): Promise<TenantInviteListDto> {
    return { items: await this.invites.list() };
  }

  @Post()
  @AuditAction({ domain: 'auth', action: 'invite_create', label: '创建邀请', objectType: 'tenant_invite' })
  @HttpCode(201)
  @ApiOperation({ summary: '创建邀请：绑定本租户自定义角色并返回一次性链接' })
  @ApiBody({ type: TenantInviteCreateBodyDto })
  @ApiCreatedResponse({ type: TenantInviteCreatedDto })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(inviteCreateSchema)) body: InviteCreateInput,
    @Req() req: Request,
  ): Promise<TenantInviteCreatedDto> {
    return this.invites.create(body, user.userId, requestOrigin(req));
  }

  @Delete(':id')
  @AuditAction({ domain: 'auth', action: 'invite_revoke', label: '撤销邀请', objectType: 'tenant_invite' })
  @HttpCode(204)
  @ApiOperation({ summary: '撤销邀请：链接立即失效' })
  revoke(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.invites.revoke(id);
  }
}
