﻿// 唯一公开出口（技术方案 §4.2）：他模块只许经此引用，禁止深入内部实现。
export { AuthService } from './auth.service.js';
export { RolesService } from './roles.service.js';
export {
  adminDataScopeMap,
  assertRowInDataScope,
  dataScopeOwnerIds,
  grantedDataScopeOwnerIds,
  isRowInDataScope,
  resolveDataScope,
} from './data-scope.js';
export { PlatformAuthService } from './platform-auth.service.js';
export { AuthModule } from './auth.module.js';
