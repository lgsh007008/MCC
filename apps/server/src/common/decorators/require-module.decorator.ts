import { SetMetadata } from '@nestjs/common';

// 租户扩展模块闸门（design/租户.md §6.5）：
// 按 module_key 校验当前租户是否存在启用的扩展定义；
// 与 @RequireFeature 并存：平台功能仍走 feature，租户扩展走 module。
export const MODULE_KEY = 'mcc:require-module';

export const RequireModule = (moduleKey: string): MethodDecorator & ClassDecorator =>
  SetMetadata(MODULE_KEY, moduleKey);
