import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { DataScopeMap, PlatformRole } from '@mcc/shared';

// 守卫上下文注入的当前账号（技术方案 §8.2：前端不做安全判断，身份一律来自服务层解析）。
export interface AuthUser {
  userId: string;
  username: string;
  // 一个用户一个角色：roleId 指向系统 ADMIN 或本租户自定义角色
  roleId: string;
  roleCode: string;
  // ADR-012：租户身份平面必须携带租户与签发时 epoch（守卫校验停用与失效）
  tenantId: string;
  tenantEpoch: number;
  // 改角色时递增，使旧访问令牌立即失效（design/账号与权限.md §4）
  permissionEpoch: number;
  // 待改密：除改密 / 登出外的业务接口由 AuthGuard 拒绝（ADR-015）
  mustChangePassword: boolean;
  // 角色级数据范围（ADR-021）：ScopeGuard 解析后挂载；key 为 scope
  dataScopes?: DataScopeMap;
}

// 平台运营身份平面（design/账号与权限.md §6）：与租户角色互不授予。
export interface PlatformAuthUser {
  userId: string;
  username: string;
  role: PlatformRole;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser => {
    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    if (!request.user) {
      throw new Error('CurrentUser 依赖鉴权守卫注入的 user，请勿在公开接口使用');
    }
    return request.user;
  },
);

export const CurrentPlatformUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): PlatformAuthUser => {
    const request = context.switchToHttp().getRequest<{ user?: PlatformAuthUser }>();
    if (!request.user) {
      throw new Error('CurrentPlatformUser 依赖平台鉴权守卫注入的 user，请勿在公开接口使用');
    }
    return request.user;
  },
);
