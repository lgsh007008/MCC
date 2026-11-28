import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { TenantService } from '../../modules/tenant/index.js';
import type { AuthUser } from '../decorators/current-user.decorator.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { MODULE_KEY } from '../decorators/require-module.decorator.js';
import { isOpsRequest } from '../ops-path.js';

// 租户扩展模块闸门（design/租户.md §6.5）：
// 登录 → 租户状态 → 平台功能 → 扩展模块 → scope；
// 只校验当前租户是否有该 module_key 的启用扩展，不替代 scope 守卫。
@Injectable()
export class ModuleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenantService: TenantService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const moduleKey = this.reflector.getAllAndOverride<string | undefined>(MODULE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!moduleKey) {
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    if (isOpsRequest(request.path)) {
      return true;
    }

    const user = request.user;
    if (!user) {
      return true;
    }

    await this.tenantService.assertModule(user.tenantId, moduleKey);
    return true;
  }
}
