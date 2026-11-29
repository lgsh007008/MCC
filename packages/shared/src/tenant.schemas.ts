import { z } from 'zod';

import { paginationQuerySchema } from './pagination.schemas';

// 租户领域边界校验（design/租户.md §5）：前后端共用，服务端以 ZodValidationPipe 落地。

export const tenantCodeSchema = z
  .string()
  .trim()
  .regex(/^TN-\d{5,}$/, '租户编号格式为 TN-00001');

export const tenantStatusSchema = z.enum(['active', 'suspended']);
export const planStatusSchema = z.enum(['active', 'inactive']);
// 开通渠道（R-租户-001）：运营开通 / 自助注册；创建后只读。
export const tenantSourceSchema = z.enum(['ops', 'self_register']);
export type TenantSourceValue = z.infer<typeof tenantSourceSchema>;
// 可售功能清单已清空（ADR-017：包装设计迁入租户扩展）：不再接受任何功能标识。
export const sellableFeatureSchema = z.string().refine(() => false, {
  message: '当前没有可售功能',
});

export const featureOverrideSchema = z.object({
  featureCode: sellableFeatureSchema,
  enabled: z.boolean(),
});
export type FeatureOverrideInput = z.infer<typeof featureOverrideSchema>;

export const tenantCreateSchema = z.object({
  name: z.string().trim().min(1, '请输入租户名称').max(100),
  planId: z.string().uuid('请选择套餐'),
  note: z.string().trim().max(500).default(''),
});
export type TenantCreateInput = z.infer<typeof tenantCreateSchema>;

export const tenantUpdateSchema = z.object({
  name: z.string().trim().min(1, '请输入租户名称').max(100),
  note: z.string().trim().max(500).default(''),
});
export type TenantUpdateInput = z.infer<typeof tenantUpdateSchema>;

export const tenantStatusInputSchema = z.object({ status: tenantStatusSchema });
export type TenantStatusInput = z.infer<typeof tenantStatusInputSchema>;

// 登录默认落地（R-租户-005）：传模块标识设置，传 null 清除（登录后进首页）。
export const tenantDefaultModuleInputSchema = z.object({
  moduleKey: z.string().trim().min(1).max(64).nullable(),
});
export type TenantDefaultModuleInput = z.infer<typeof tenantDefaultModuleInputSchema>;

export const tenantPlanInputSchema = z.object({ planId: z.string().uuid('请选择套餐') });
export type TenantPlanInput = z.infer<typeof tenantPlanInputSchema>;

export const tenantFeaturesInputSchema = z.object({
  overrides: z
    .array(featureOverrideSchema)
    .max(0)
    .refine(
      (items) => new Set(items.map((item) => item.featureCode)).size === items.length,
      '同一功能只能出现一次',
    ),
});
export type TenantFeaturesInput = z.infer<typeof tenantFeaturesInputSchema>;

// 租户扩展（design/租户.md §6.5）：运营后台登记/启停与菜单设置。
export const tenantExtensionStatusSchema = z.enum(['active', 'disabled', 'archived']);

const tenantExtensionCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z][a-z0-9_]*$/, '标识只能使用小写字母、数字与下划线');

export const tenantExtensionCreateSchema = z.object({
  name: z.string().trim().min(1, '请输入扩展名称').max(64),
  moduleKey: tenantExtensionCodeSchema,
  extensionCode: tenantExtensionCodeSchema,
  defaultGroup: z.string().trim().max(64).default(''),
  defaultSort: z.coerce.number().int().min(0).max(9999).default(0),
  note: z.string().trim().max(500).default(''),
});
export type TenantExtensionCreateInput = z.infer<typeof tenantExtensionCreateSchema>;

export const tenantExtensionUpdateSchema = z.object({
  name: z.string().trim().min(1, '请输入扩展名称').max(64),
  defaultGroup: z.string().trim().max(64).default(''),
  defaultSort: z.coerce.number().int().min(0).max(9999).default(0),
  note: z.string().trim().max(500).default(''),
});
export type TenantExtensionUpdateInput = z.infer<typeof tenantExtensionUpdateSchema>;

export const tenantExtensionStatusInputSchema = z.object({ status: tenantExtensionStatusSchema });
export type TenantExtensionStatusInput = z.infer<typeof tenantExtensionStatusInputSchema>;

export const tenantNavSettingSchema = z.object({
  itemKey: z.string().trim().min(1).max(128),
  groupKey: z.string().trim().min(1).max(64),
  sort: z.coerce.number().int().min(0).max(9999),
  visible: z.boolean(),
});
export type TenantNavSettingInput = z.infer<typeof tenantNavSettingSchema>;

export const tenantNavSettingsInputSchema = z.object({
  items: z.array(tenantNavSettingSchema).max(200),
});
export type TenantNavSettingsInput = z.infer<typeof tenantNavSettingsInputSchema>;

// 行业包（design/租户.md §6.5）：包只是安装单元，成员由代码 availability.packageKey 反推。
export const packageStatusSchema = z.enum(['active', 'inactive']);

export const packageKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z][a-z0-9_]*$/, '标识只能使用小写字母、数字与下划线');

export const packageCreateSchema = z.object({
  packageKey: packageKeySchema,
  name: z.string().trim().min(1, '请输入行业包名称').max(64),
  note: z.string().trim().max(500).default(''),
});
export type PackageCreateInput = z.infer<typeof packageCreateSchema>;

export const packageUpdateSchema = z.object({
  name: z.string().trim().min(1, '请输入行业包名称').max(64),
  note: z.string().trim().max(500).default(''),
});
export type PackageUpdateInput = z.infer<typeof packageUpdateSchema>;

export const packageStatusInputSchema = z.object({ status: packageStatusSchema });
export type PackageStatusInput = z.infer<typeof packageStatusInputSchema>;

// 安装：缺省安装包内全部成员；指定 moduleKeys 时只装子集（须都是包成员）。
export const tenantPackageInstallSchema = z.object({
  packageKey: packageKeySchema,
  moduleKeys: z
    .array(z.string().trim().min(1).max(64))
    .max(50)
    .optional()
    .refine(
      (items) => !items || new Set(items).size === items.length,
      '同一模块只能出现一次',
    ),
});
export type TenantPackageInstallInput = z.infer<typeof tenantPackageInstallSchema>;

export const tenantListQuerySchema = paginationQuerySchema.extend({
  code: z.string().trim().max(32).optional(),
  name: z.string().trim().max(100).optional(),
  status: tenantStatusSchema.optional(),
  planId: z.string().uuid().optional(),
  source: tenantSourceSchema.optional(),
});
export type TenantListQuery = z.infer<typeof tenantListQuerySchema>;

export const planCreateSchema = z.object({
  name: z.string().trim().min(1, '请输入套餐名称').max(64),
  maxAccounts: z.coerce.number().int().min(0).max(100000),
  featureCodes: z
    .array(sellableFeatureSchema)
    .max(0)
    .default([])
    .refine(
      (items) => new Set(items).size === items.length,
      '同一功能只能出现一次',
    ),
  note: z.string().trim().max(500).default(''),
});
export type PlanCreateInput = z.infer<typeof planCreateSchema>;

export const planUpdateSchema = planCreateSchema;
export type PlanUpdateInput = z.infer<typeof planUpdateSchema>;

export const planStatusInputSchema = z.object({ status: planStatusSchema });
export type PlanStatusInput = z.infer<typeof planStatusInputSchema>;

// 可售功能清单已清空（ADR-017）：套餐只承载账号额度，不再配置功能选项。
export const featureOptions: Array<{ value: string; label: string }> = [];
