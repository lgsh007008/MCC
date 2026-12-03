import { z } from 'zod';
import {
  FORBIDDEN_CUSTOM_SCOPE,
  ROLE_CODE_PATTERN,
  ROLE_DESCRIPTION_MAX,
  ROLE_NAME_MAX,
  SCOPES,
  isReservedRoleCode,
  normalizeScopes,
} from './auth.permissions';
import { DATA_SCOPE_TYPES } from './auth.data-scope';
import { packageKeySchema } from './tenant.schemas';

// 账号与权限领域的边界校验 schema（design/账号与权限.md §3）：
// 前后端共用同一份（技术方案 §8.4），服务层以 ZodValidationPipe 落地。

// 手机号是租户用户唯一登录标识（ADR-015）：11 位中国大陆手机号，写入前统一去空格。
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^1[3-9]\d{9}$/, '请输入 11 位手机号');

export const loginSchema = z.object({
  // 手机号全局唯一，服务端据此反查用户与租户（design/账号与权限.md §6）
  phone: phoneSchema,
  password: z.string().min(1).max(128),
  // 「记住登录」：勾选 → 刷新令牌 30 天；不勾选 → 会话级（design/账号与权限.md §4）
  rememberMe: z.boolean().default(false),
});
export type LoginInput = z.infer<typeof loginSchema>;

// 自助注册（R-账号与权限-005）：企业名称 + 首管理员，即时开通并自动登录。
// 确认密码只在前端校验，不进入契约；rememberMe 默认 true，与登录页勾选口径一致。
export const registerSchema = z.object({
  companyName: z.string().trim().min(1, '请输入企业名称').max(100),
  username: z.string().trim().min(1, '请输入姓名').max(64),
  phone: phoneSchema,
  password: z.string().min(8, '密码至少 8 位').max(128),
  // 可选行业包（design/行业包.md）：注册成功后安装；缺省只开通内核，等平台运营装包。
  packageKey: packageKeySchema.optional(),
  rememberMe: z.boolean().default(true),
});
export type RegisterInput = z.infer<typeof registerSchema>;

// 平台运营登录（/ops/login）：与租户登录互不通用（R-账号与权限-004）
export const platformLoginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().default(false),
});
export type PlatformLoginInput = z.infer<typeof platformLoginSchema>;

export const platformUserCreateSchema = z.object({
  username: z.string().trim().min(1, '请输入账号').max(64),
  password: z.string().min(8, '密码至少 8 位').max(128),
  role: z.enum(['PLATFORM_ADMIN']).default('PLATFORM_ADMIN'),
});
export type PlatformUserCreateInput = z.infer<typeof platformUserCreateSchema>;

export const platformUserStatusInputSchema = z.object({
  status: z.enum(['active', 'inactive']),
});
export type PlatformUserStatusInput = z.infer<typeof platformUserStatusInputSchema>;

export const platformUserResetPasswordSchema = z.object({
  password: z.string().min(8, '密码至少 8 位').max(128),
});
export type PlatformUserResetPasswordInput = z.infer<typeof platformUserResetPasswordSchema>;

export const platformUserListQuerySchema = z.object({
  keyword: z.string().trim().max(64).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PlatformUserListQuery = z.infer<typeof platformUserListQuerySchema>;

// 平台运营在租户详情内补建 / 新增租户管理员（R-账号与权限-004）
export const tenantAdminCreateSchema = z.object({
  username: z.string().trim().min(1, '请输入姓名').max(64),
  phone: phoneSchema,
  password: z.string().min(8, '密码至少 8 位').max(128),
});
export type TenantAdminCreateInput = z.infer<typeof tenantAdminCreateSchema>;

export const tenantAdminPhoneInputSchema = z.object({
  phone: phoneSchema,
});
export type TenantAdminPhoneInput = z.infer<typeof tenantAdminPhoneInputSchema>;

export const tenantAdminResetPasswordSchema = z.object({
  password: z.string().min(8, '密码至少 8 位').max(128),
});
export type TenantAdminResetPasswordInput = z.infer<typeof tenantAdminResetPasswordSchema>;

export const tenantAccountCountsQuerySchema = z.object({
  tenantIds: z.string().trim().min(1),
});
export type TenantAccountCountsQuery = z.infer<typeof tenantAccountCountsQuerySchema>;

// 刷新令牌：web 经 httpOnly Cookie 传递；无 Cookie 客户端
// 可经请求体传递（design/账号与权限.md §4）。
export const refreshSchema = z.object({
  refreshToken: z.string().min(1).max(512).optional(),
});
export type RefreshInput = z.infer<typeof refreshSchema>;

// 登出令牌经 httpOnly Cookie 传递，请求体为空。
export const logoutSchema = z.object({});
export type LogoutInput = z.infer<typeof logoutSchema>;

export const changePasswordSchema = z.object({
  oldPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// ── 角色管理（R-账号与权限-006）────────────────────────────
export const roleCodeSchema = z
  .string()
  .trim()
  .min(1, '请输入角色 code')
  .regex(ROLE_CODE_PATTERN, '角色 code 只能使用大写字母、数字与下划线，且以字母开头')
  .refine((value) => !isReservedRoleCode(value), 'ADMIN 为系统保留 code');

export const roleNameSchema = z
  .string()
  .trim()
  .min(1, '请输入角色名称')
  .max(ROLE_NAME_MAX, `角色名称不能超过 ${ROLE_NAME_MAX} 字`);

export const roleDescriptionSchema = z
  .string()
  .trim()
  .max(ROLE_DESCRIPTION_MAX, `角色描述不能超过 ${ROLE_DESCRIPTION_MAX} 字`);

export const roleScopesSchema = z
  .array(z.enum(SCOPES))
  .min(1, '至少选择 1 个权限')
  .refine(
    (scopes) => !scopes.includes(FORBIDDEN_CUSTOM_SCOPE),
    '自定义角色不能包含账号管理权限',
  )
  .transform(normalizeScopes);

export const roleDataScopeSchema = z
  .object({
    scope: z.enum(SCOPES),
    scopeType: z.enum(DATA_SCOPE_TYPES),
    userIds: z.array(z.string().uuid()).default([]),
  })
  .superRefine((value, ctx) => {
    if (value.scopeType === 'CUSTOM' && value.userIds.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: '指定人员至少选择 1 人' });
    }
    if (value.scopeType !== 'CUSTOM' && value.userIds.length > 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: '仅「指定人员」可携带人员' });
    }
  });

export const roleDataScopesSchema = z
  .array(roleDataScopeSchema)
  .refine(
    (rows) => new Set(rows.map((row) => row.scope)).size === rows.length,
    '同一权限不能重复配置数据范围',
  );

export type RoleDataScopeInput = z.infer<typeof roleDataScopeSchema>;

export const roleCreateSchema = z.object({
  name: roleNameSchema,
  code: roleCodeSchema,
  description: roleDescriptionSchema.default(''),
  scopes: roleScopesSchema,
  dataScopes: roleDataScopesSchema.default([]),
  isActive: z.boolean().default(true),
});
export type RoleCreateInput = z.infer<typeof roleCreateSchema>;

export const roleUpdateSchema = z.object({
  name: roleNameSchema,
  description: roleDescriptionSchema,
  scopes: roleScopesSchema,
  dataScopes: roleDataScopesSchema.default([]),
});
export type RoleUpdateInput = z.infer<typeof roleUpdateSchema>;

// 启用 / 停用与编辑分离：状态是独立操作，不随角色表单提交
export const roleStatusSchema = z.object({
  isActive: z.boolean(),
});
export type RoleStatusInput = z.infer<typeof roleStatusSchema>;

export const roleCloneSchema = z.object({
  name: roleNameSchema,
  code: roleCodeSchema,
});
export type RoleCloneInput = z.infer<typeof roleCloneSchema>;

// ── 账号管理（R-账号与权限-002）────────────────────────────
// 一个用户一个角色；角色必填、无默认（R-账号与权限-006）。
export const userCreateSchema = z.object({
  username: z.string().trim().min(1, '请输入姓名').max(64),
  phone: phoneSchema,
  password: z.string().min(8, '密码至少 8 位').max(128),
  roleId: z.string().uuid('请选择角色'),
});
export type UserCreateInput = z.infer<typeof userCreateSchema>;

// ── 员工邀请加入（R-账号与权限-007）────────────────────────
export const inviteCreateSchema = z.object({
  roleId: z.string().uuid('请选择角色'),
  // 默认 7 天，可缩短到 1 天
  expiresInDays: z.coerce.number().int().min(1).max(30).default(7),
});
export type InviteCreateInput = z.infer<typeof inviteCreateSchema>;

export const joinContextQuerySchema = z.object({
  token: z.string().trim().min(16).max(256),
});
export type JoinContextQuery = z.infer<typeof joinContextQuerySchema>;

export const joinSchema = z.object({
  token: z.string().trim().min(16).max(256),
  username: z.string().trim().min(1, '请输入姓名').max(64),
  phone: phoneSchema,
  password: z.string().min(8, '密码至少 8 位').max(128),
  rememberMe: z.boolean().default(true),
});
export type JoinInput = z.infer<typeof joinSchema>;

export const userPhoneInputSchema = z.object({
  phone: phoneSchema,
});
export type UserPhoneInput = z.infer<typeof userPhoneInputSchema>;

export const userNameInputSchema = z.object({
  username: z.string().trim().min(1, '请输入姓名').max(64),
});
export type UserNameInput = z.infer<typeof userNameInputSchema>;

export const userStatusInputSchema = z.object({
  status: z.enum(['active', 'inactive']),
});
export type UserStatusInput = z.infer<typeof userStatusInputSchema>;

export const userRoleInputSchema = z.object({
  roleId: z.string().uuid('请选择角色'),
});
export type UserRoleInput = z.infer<typeof userRoleInputSchema>;

export const userResetPasswordSchema = z.object({
  password: z.string().min(8, '密码至少 8 位').max(128),
});
export type UserResetPasswordInput = z.infer<typeof userResetPasswordSchema>;

export const userListQuerySchema = z.object({
  keyword: z.string().trim().max(64).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type UserListQuery = z.infer<typeof userListQuerySchema>;