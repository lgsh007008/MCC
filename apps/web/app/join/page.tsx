import Link from 'next/link';
import type { ApiSchemas } from '@mcc/shared';
import { normalizeTenantThemeKey } from '@mcc/shared';
import { AuthShell, type AuthShellBrand } from '@/components/auth/auth-shell';
import { JoinForm } from '@/components/auth/join-form';
import { TenantThemeScope } from '@/components/theme/tenant-theme';
import { TenantThemeScript } from '@/components/theme/tenant-theme-script';

type JoinContext = ApiSchemas['JoinContextDto'];

// 无 token / 无效 token 的中性壳：不显示平台品牌与表单（product/账号与权限.md R-账号与权限-007）
const NEUTRAL_BRAND: AuthShellBrand = {
  displayName: '',
  loginTitle: '加入企业',
  loginSubtitle: '',
  rightPanelMode: 'neutral',
  featureBullets: [],
};

const INVALID_MESSAGE = '请联系管理员获取邀请链接。';

// 员工邀请加入页（R-账号与权限-007 / design/账号与权限.md §10）：
// 服务端按 token 取上下文（含租户品牌与主题），首屏直接渲染，客户端表单只消费初始数据。
async function loadJoinContext(token: string): Promise<JoinContext | null> {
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

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}): Promise<React.ReactElement> {
  const { token: rawToken } = await searchParams;
  const token = (rawToken ?? '').trim();
  const context = token ? await loadJoinContext(token) : null;
  if (!context) {
    return <JoinNeutralShell message={INVALID_MESSAGE} />;
  }

  const themePalette = normalizeTenantThemeKey(context.themePalette);
  return (
    <>
      <TenantThemeScript palette={themePalette} />
      <TenantThemeScope palette={themePalette} />
      <JoinForm token={token} context={context} />
    </>
  );
}
