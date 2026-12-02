import type {
  ApiSchemas,
  BrandingRightPanelModeValue,
  TenantThemeKey,
} from '@mcc/shared';

// 品牌与域名表单模型（design/租户.md §6.7 / §7）：
// 编辑页与只读预览页共用同一份结构与回退口径，避免两处各写一套。

type TenantBranding = ApiSchemas['TenantBrandingDto'];

export interface BrandingForm {
  subdomain: string;
  displayName: string;
  logoPath: string;
  loginTitle: string;
  loginSubtitle: string;
  rightPanelMode: BrandingRightPanelModeValue;
  rightPanelImagePath: string;
  featureBullets: string;
  footerText: string;
  supportPhone: string;
  supportEmail: string;
  browserTitle: string;
  showJoinEntry: boolean;
  themePalette: TenantThemeKey;
}

export interface BrandingPreviewModel {
  subdomain: string | null;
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

export const toForm = (data: TenantBranding): BrandingForm => ({
  subdomain: data.subdomain ?? '',
  displayName: data.displayName,
  logoPath: data.logoPath ?? '',
  loginTitle: data.loginTitle,
  loginSubtitle: data.loginSubtitle,
  rightPanelMode: data.rightPanelMode,
  rightPanelImagePath: data.rightPanelImagePath ?? '',
  featureBullets: data.featureBullets.join('\n'),
  footerText: data.footerText,
  supportPhone: data.supportPhone,
  supportEmail: data.supportEmail,
  browserTitle: data.browserTitle,
  showJoinEntry: data.showJoinEntry,
  themePalette: data.themePalette,
});

/** 预览展示口径：与真实登录页 / 加入页一致地处理空值与能力说明。 */
export function toPreviewModel(
  form: BrandingForm,
  fallbackDisplayName = '',
): BrandingPreviewModel {
  const displayName = form.displayName.trim() || fallbackDisplayName.trim() || '企业名称';
  return {
    subdomain: form.subdomain.trim() || null,
    displayName,
    logoUrl: form.logoPath.trim() || null,
    loginTitle: form.loginTitle.trim() || '登录',
    loginSubtitle: form.loginSubtitle.trim() || displayName,
    rightPanelMode: form.rightPanelMode,
    rightPanelImageUrl: form.rightPanelImagePath.trim() || null,
    featureBullets: form.featureBullets
      .split('\n')
      .map((item) => item.trim())
      .filter((item) => item !== '')
      .slice(0, 3),
    footerText: form.footerText.trim(),
    supportPhone: form.supportPhone.trim(),
    supportEmail: form.supportEmail.trim(),
    browserTitle: form.browserTitle.trim(),
    showJoinEntry: form.showJoinEntry,
    themePalette: form.themePalette,
  };
}
