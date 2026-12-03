import { cache } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import type { ApiSchemas, TenantThemeKey } from '@mcc/shared';
import { normalizeTenantThemeKey } from '@mcc/shared';
import { AuthShell, type AuthShellBrand } from '@/components/auth/auth-shell';
import { JoinForm } from '@/components/auth/join-form';
import { TenantThemeScope } from '@/components/theme/tenant-theme';
import { TenantThemeScript } from '@/components/theme/tenant-theme-script';
import {
  resolveTenantBrandingByHost,
  tenantBrandingMetadata,
  type ServerTenantBranding,
} from '@/lib/tenant-branding-server';

type JoinContext = ApiSchemas['JoinContextDto'];

// 无 token / token 无效的中性壳：主站或未知子域，不显示租户品牌与表单
const NEUTRAL_BRAND: AuthShellBrand = {
  displayName: '',
  loginTitle: '加入企业',
  loginSubtitle: '',
  rightPanelMode: 'neutral',
  featureBullets: [],
};

const NO_TOKEN_MESSAGE = '请使用管理员发送的邀请链接。';
const INVALID_MESSAGE = '邀请链接无效或已过期，请使用管理员发送的新链接。';

const toRightPanelMode = (value?: string | null): AuthShellBrand['rightPanelMode'] =>
  value === 'image' || value === 'hidden' ? value : 'neutral';

const toAuthBrand = (branding: ServerTenantBranding): AuthShellBrand => ({
  displayName: branding.displayName ?? '',
  logoUrl: branding.logoUrl ?? null,
  loginTitle: '加入企业',
  loginSubtitle: branding.loginSubtitle || branding.displayName || '',
  rightPanelMode: toRightPanelMode(branding.rightPanelMode),
  rightPanelImageUrl: branding.rightPanelImageUrl ?? null,
  featureBullets: branding.featureBullets ?? [],
  footerText: branding.footerText,
  supportPhone: branding.supportPhone,
  supportEmail: branding.supportEmail,
  browserTitle: branding.browserTitle,
});

// 员工邀请加入页（R-账号与权限-007 / design/账号与权限.md §10）：
// 服务端按 token 取上下文（含租户品牌与主题），首屏直接渲染，客户端表单只消费初始数据。
const loadJoinContext = cache(async (token: string): Promise<JoinContext | null> => {
  const base = process.env.API_INTERNAL_URL ?? 'http://localhost:3001';
  try {
    const response = await fetch(
      `${base}/api/v1/auth/join-context?token=${encodeURIComponent(token)}`,
      { cache: 'no-store' },
    );
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as JoinContext;
  } catch {
    return null;
  }
});

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}): Promise<Metadata> {
  const { token: rawToken } = await searchParams;
  const token = (rawToken ?? '').trim();
  const context = token ? await loadJoinContext(token) : null;
  if (context) {
    return tenantBrandingMetadata(context, '加入企业');
  }
  const branding = await resolveTenantBrandingByHost();
  return tenantBrandingMetadata(branding, '加入企业');
}

function JoinNeutralShell({ message }: { message: string }): React.ReactElement {
  return (
    <AuthShell
      title="加入企业"
      subtitle="员工邀请加入"
      stageTestId="join-stage"
      brand={NEUTRAL_BRAND}
    >
      <p className="text-sm text-muted-foreground">{message}</p>
      <p className="mt-5 text-sm">
        <Link href="/login" className="font-medium text-link underline-offset-4 hover:underline">
          返回登录
        </Link>
      </p>
    </AuthShell>
  );
}

// 无有效邀请码时的品牌壳：保留当前租户品牌与主题，但不渲染表单，避免被当成注册入口。
function JoinBrandedShell({
  brand,
  message,
  palette,
}: {
  brand: AuthShellBrand;
  message: string;
  palette: TenantThemeKey;
}): React.ReactElement {
  return (
    <>
      <TenantThemeScript palette={palette} />
      <TenantThemeScope palette={palette} />
      <AuthShell
        title="加入企业"
        subtitle={brand.loginSubtitle || brand.displayName}
        stageTestId="join-stage"
        brand={brand}
      >
        <p className="text-sm text-muted-foreground">{message}</p>
        <p className="mt-5 text-sm">
          <Link href="/login" className="font-medium text-link underline-offset-4 hover:underline">
            返回登录
          </Link>
        </p>
      </AuthShell>
    </>
  );
}

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}): Promise<React.ReactElement> {
  const { token: rawToken } = await searchParams;
  const token = (rawToken ?? '').trim();
  const context = token ? await loadJoinContext(token) : null;
  if (context) {
    const themePalette = normalizeTenantThemeKey(context.themePalette);
    return (
      <>
        <TenantThemeScript palette={themePalette} />
        <TenantThemeScope palette={themePalette} />
        <JoinForm token={token} context={context} />
      </>
    );
  }

  // 无 token 或 token 无效：在租户子域下按 Host 渲染品牌壳，仍隐藏表单；
  // 主站或未知子域保持平台中性壳。
  const branding = await resolveTenantBrandingByHost();
  if (branding) {
    const palette = normalizeTenantThemeKey(branding.themePalette);
    return (
      <JoinBrandedShell
        brand={toAuthBrand(branding)}
        message={token ? INVALID_MESSAGE : NO_TOKEN_MESSAGE}
        palette={palette}
      />
    );
  }
  return <JoinNeutralShell message={token ? INVALID_MESSAGE : NO_TOKEN_MESSAGE} />;
}
