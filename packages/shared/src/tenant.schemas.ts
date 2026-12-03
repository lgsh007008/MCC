import { z } from 'zod';

import { paginationQuerySchema } from './pagination.schemas';
import {
  DEFAULT_TENANT_THEME,
  tenantThemeKeySchema,
  type TenantThemeKey,
} from './tenant-theme';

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
  // 可选子域前缀：开通时设置，创建后锁定不可改（R-租户-006）
  subdomain: z.string().trim().max(20).nullable().default(null),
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

// 租户首页模式（R-平台布局-005 / R-租户-005）：通用首页或指定模块首页。
// module 模式必须有模块标识；generic 模式不允许携带模块标识。
export const tenantHomeModeSchema = z.enum(['generic', 'module']);
export type TenantHomeMode = z.infer<typeof tenantHomeModeSchema>;

/** 首页标签自定义名上限（R-租户-005）：trim 后允许为空，空表示自动取名。 */
export const TENANT_HOME_TAB_TITLE_MAX_LENGTH = 16;

export const tenantHomeInputSchema = z
  .object({
    mode: tenantHomeModeSchema,
    moduleKey: z.string().trim().min(1).max(64).nullable().default(null),
    homeTabTitle: z
      .string()
      .trim()
      .max(
        TENANT_HOME_TAB_TITLE_MAX_LENGTH,
        `首页标签名不能超过 ${TENANT_HOME_TAB_TITLE_MAX_LENGTH} 个字符`,
      )
      .default(''),
  })
  .superRefine((value, ctx) => {
    if (value.mode === 'module' && !value.moduleKey) {
      ctx.addIssue({
        code: 'custom',
        path: ['moduleKey'],
        message: '请选择首页模块',
      });
    }
    if (value.mode === 'generic' && value.moduleKey) {
      ctx.addIssue({
        code: 'custom',
        path: ['moduleKey'],
        message: '通用首页不能指定模块',
      });
    }
  });
export type TenantHomeInput = z.infer<typeof tenantHomeInputSchema>;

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
  note: z.string().trim().max(500).default(''),
});
export type TenantExtensionCreateInput = z.infer<typeof tenantExtensionCreateSchema>;

export const tenantExtensionUpdateSchema = z.object({
  name: z.string().trim().min(1, '请输入扩展名称').max(64),
  note: z.string().trim().max(500).default(''),
});
export type TenantExtensionUpdateInput = z.infer<typeof tenantExtensionUpdateSchema>;

export const tenantExtensionStatusInputSchema = z.object({ status: tenantExtensionStatusSchema });
export type TenantExtensionStatusInput = z.infer<typeof tenantExtensionStatusInputSchema>;

// 租户菜单设置（design/租户.md §6.5）：节点 key 取 NAV_GROUPS / NAV_ITEMS 的 key；
// 只存排序与显隐覆盖，不复制菜单目录；保存为全量覆盖。
export const tenantMenuNodeSettingSchema = z.object({
  key: z.string().trim().min(1).max(128),
  sort: z.coerce.number().int().min(0).max(9999),
  visible: z.boolean(),
});
export type TenantMenuNodeSettingInput = z.infer<typeof tenantMenuNodeSettingSchema>;

export const tenantMenuSettingsInputSchema = z.object({
  groups: z.array(tenantMenuNodeSettingSchema).max(50),
  items: z.array(tenantMenuNodeSettingSchema).max(500),
});
export type TenantMenuSettingsInput = z.infer<typeof tenantMenuSettingsInputSchema>;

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

// ── 租户子域与品牌（R-租户-006，ADR-019）────────────────────
export const RESERVED_SUBDOMAINS = [
  'www',
  'ops',
  'api',
  'admin',
  'm',
  'login',
  'register',
  'join',
  'mail',
  'smtp',
  'imap',
  'pop',
  'ftp',
  'static',
  'cdn',
  'assets',
  'app',
  'status',
  'docs',
  'help',
  'support',
  'billing',
  'test',
  'staging',
  'dev',
  'demo',
] as const;

export const tenantSubdomainSchema = z
  .string()
  .trim()
  .min(3, '子域前缀至少 3 位')
  .max(20, '子域前缀最多 20 位')
  .regex(/^[a-z0-9][a-z0-9-]*[a-z0-9]$/, '只能使用小写字母、数字与连字符，首尾必须是字母或数字')
  .refine((value) => !RESERVED_SUBDOMAINS.includes(value as (typeof RESERVED_SUBDOMAINS)[number]), '该前缀为系统保留');
export type TenantSubdomain = z.infer<typeof tenantSubdomainSchema>;

export const brandingRightPanelModeSchema = z.enum(['neutral', 'image', 'hidden']);
export type BrandingRightPanelModeValue = z.infer<typeof brandingRightPanelModeSchema>;

export const tenantBrandingUpdateSchema = z.object({
  // 空字符串按未设置处理；非空时由服务端再用 tenantSubdomainSchema 校验
  subdomain: z.string().trim().max(20).nullable().default(null),
  displayName: z.string().trim().max(60).default(''),
  logoPath: z.string().trim().max(512).nullable().default(null),
  loginTitle: z.string().trim().max(30).default('登录'),
  loginSubtitle: z.string().trim().max(60).default(''),
  rightPanelMode: brandingRightPanelModeSchema.default('neutral'),
  rightPanelImagePath: z.string().trim().max(512).nullable().default(null),
  featureBullets: z.array(z.string().trim().min(1).max(40)).max(3).default([]),
  footerText: z.string().trim().max(200).default(''),
  supportPhone: z.string().trim().max(40).default(''),
  supportEmail: z.string().trim().max(120).default(''),
  browserTitle: z.string().trim().max(40).default(''),
  showJoinEntry: z.boolean().default(false),
  themePalette: tenantThemeKeySchema.default(DEFAULT_TENANT_THEME),
});
export type TenantBrandingUpdateInput = z.infer<typeof tenantBrandingUpdateSchema>;

export interface TenantBrandingView {
  subdomain: string | null;
  displayName: string;
  logoPath: string | null;
  loginTitle: string;
  loginSubtitle: string;
  rightPanelMode: BrandingRightPanelModeValue;
  rightPanelImagePath: string | null;
  featureBullets: string[];
  footerText: string;
  supportPhone: string;
  supportEmail: string;
  browserTitle: string;
  showJoinEntry: boolean;
  themePalette: TenantThemeKey;
}

export interface PublicTenantHost {
  isTenantHost: boolean;
  tenantActive: boolean;
}

export interface PublicTenantBranding {
  subdomain: string;
  displayName: string;
  logoUrl: string | null;
  loginTitle: string;
  loginSubtitle: string;
  rightPanelMode: BrandingRightPanelModeValue;
  rightPanelImageUrl: string | null;
  featureBullets: string[];
  footerText: string;
  supportPhone: string;
  supportEmail: string;
  browserTitle: string;
  showJoinEntry: boolean;
  themePalette: TenantThemeKey;
}
