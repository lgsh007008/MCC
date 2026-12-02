import { z } from 'zod';

// 租户主题色板注册表（R-租户-006）：唯一维护 key 与中文名。
// 颜色取值不在此处，唯一源为 packages/tokens/src/tokens.css 的
// [data-tenant-theme='<key>'] 作用域；接口与数据库只流转 key。
// 新增色板：本数组加 key → tokens.css 加块 → 跑对比度单测，不需要数据库迁移。
export const TENANT_THEME_KEYS = [
  'forest',
  'teal',
  'ocean',
  'indigo',
  'plum',
  'slate',
  'orange',
] as const;

export type TenantThemeKey = (typeof TENANT_THEME_KEYS)[number];

export const DEFAULT_TENANT_THEME: TenantThemeKey = 'forest';

export const TENANT_THEME_LABELS: Record<TenantThemeKey, string> = {
  forest: '松绿',
  teal: '青碧',
  ocean: '海蓝',
  indigo: '靛蓝',
  plum: '梅紫',
  slate: '石板',
  orange: '暖橙',
};

export const tenantThemeKeySchema = z.enum(TENANT_THEME_KEYS);
export type TenantThemeKeyInput = z.infer<typeof tenantThemeKeySchema>;

export const TENANT_THEME_OPTIONS: ReadonlyArray<{
  value: TenantThemeKey;
  label: string;
}> = TENANT_THEME_KEYS.map((value) => ({
  value,
  label: TENANT_THEME_LABELS[value],
}));

/** 库中未知值 / 历史空值统一回退默认色板，避免公开接口 500。 */
export function normalizeTenantThemeKey(
  value: string | null | undefined,
): TenantThemeKey {
  return typeof value === 'string' &&
    (TENANT_THEME_KEYS as readonly string[]).includes(value)
    ? (value as TenantThemeKey)
    : DEFAULT_TENANT_THEME;
}
