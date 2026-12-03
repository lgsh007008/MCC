'use client';

import * as React from 'react';
import Link from 'next/link';
import { loginSchema, normalizeTenantThemeKey, type ApiSchemas } from '@mcc/shared';
import { Eye, EyeOff } from 'lucide-react';
import { AuthShell, type AuthShellBrand } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authSession } from '@/lib/auth/session';
import { resolveHomePath } from '@/lib/nav';
import { api, refreshSession } from '@/lib/api';

type PublicBranding = ApiSchemas['PublicTenantBrandingDto'];

// 品牌加载中的中性壳：不出现平台品牌、3D 与包装行业文案，避免租户子域闪烁平台内容
const NEUTRAL_BRAND: AuthShellBrand = {
  displayName: '',
  loginTitle: '登录',
  loginSubtitle: '',
  rightPanelMode: 'neutral',
  featureBullets: [],
};

// 登录页（product/账号与权限.md R-账号与权限-001 / design/账号与权限.md §7）：
// 与注册页共用 AuthShell；桌面左表单、右中性平台面板，手机表单优先。
// 租户子域按公开品牌接口渲染租户品牌（R-租户-006），主站保持平台品牌。
// 字段、校验、记住登录与成功后分流保持不变。
export default function LoginPage(): React.ReactElement {
  const [phone, setPhone] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [rememberMe, setRememberMe] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [branding, setBranding] = React.useState<PublicBranding | null>(null);
  const [brandingLoaded, setBrandingLoaded] = React.useState(false);
  const [tenantUnavailable, setTenantUnavailable] = React.useState(false);
  const [mainSiteUrl, setMainSiteUrl] = React.useState<string | null>(null);
  // 从子域根进入时先静默判定会话，避免已登录用户看到登录表单（R-租户-006）。
  const [checkingSession, setCheckingSession] = React.useState(false);

  // 同源请求：Host 自动带上，服务端按子域返回品牌；404 时再判断是否为未知 / 停用子域。
  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data, response } = await api.GET('/api/v1/public/tenant-branding');
        if (cancelled) {
          return;
        }
        if (response.ok && data) {
          setBranding(data);
          // 主题兜底（R-租户-006）：服务端 layout 已注入时此处幂等；主站品牌接口 404 不会走到这里。
          document.documentElement.setAttribute(
            'data-tenant-theme',
            normalizeTenantThemeKey(data.themePalette),
          );
          // 子域品牌加载成功即确认当前是租户子域：取主站地址给「返回首页」使用。
          const host = await api.GET('/api/v1/public/tenant-host');
          if (!cancelled && host.response.ok && host.data?.mainSiteUrl) {
            setMainSiteUrl(host.data.mainSiteUrl);
          }
          return;
        }
        // 主站 / 未配置基域：tenant-host 返回 isTenantHost=false，保持平台品牌；
        // 命中子域但租户不存在或停用：显示中性提示，不展示平台登录表单。
        const host = await api.GET('/api/v1/public/tenant-host');
        if (!cancelled && host.response.ok && host.data?.isTenantHost && !host.data.tenantActive) {
          setTenantUnavailable(true);
          setMainSiteUrl(host.data.mainSiteUrl ?? null);
        }
      } catch {
        // 网络失败按主站品牌处理
      } finally {
        if (!cancelled) {
          setBrandingLoaded(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // 子域根已登录的用户不应看到登录表单（R-租户-006）：
  // 只在 `from=tenant-root` 入口做一次静默会话校验，成功后按视口进 /admin 或 /m；
  // 失败（未登录 / 会话失效）清除标记并显示表单。主站直接打开 /login 不触发。
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('from') !== 'tenant-root') {
      return;
    }
    setCheckingSession(true);
    void (async () => {
      const ok = await refreshSession();
      if (ok) {
        const narrow = window.matchMedia('(max-width: 767px)').matches;
        window.location.replace(narrow ? '/m' : '/admin');
        return;
      }
      window.history.replaceState(null, '', '/login');
      setCheckingSession(false);
    })();
  }, []);

  const platformMode = brandingLoaded && branding === null;
  const brand: AuthShellBrand | undefined = branding
    ? {
        displayName: branding.displayName,
        logoUrl: branding.logoUrl,
        loginTitle: branding.loginTitle,
        loginSubtitle: branding.loginSubtitle,
        rightPanelMode: branding.rightPanelMode,
        rightPanelImageUrl: branding.rightPanelImageUrl,
        featureBullets: branding.featureBullets,
        footerText: branding.footerText,
        supportPhone: branding.supportPhone,
        supportEmail: branding.supportEmail,
        browserTitle: branding.browserTitle,
      }
    : platformMode
      ? undefined
      : NEUTRAL_BRAND;


  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ phone, password, rememberMe });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? '输入不合法');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error, response } = await api.POST('/api/v1/auth/login', {
        body: parsed.data,
      });
      if (response.ok && data) {
        authSession.set(data.accessToken, {
          features: data.features,
          extensions: data.extensions,
          menuSettings: data.menuSettings,
          permissions: data.permissions,
          role: data.role,
          mustChangePassword: data.mustChangePassword,
          homeMode: data.homeMode,
          homeModuleKey: data.homeModuleKey,
          homeTabTitle: data.homeTabTitle,
        });
        // 两端共用登录页：窄屏进移动 Web 入口；宽屏进入租户首页目标（通用首页或模块首页）。
        const target = resolveHomePath(
          authSession.homeMode(),
          authSession.homeModuleKey(),
          authSession.permissions(),
          authSession.extensions(),
        );
        const narrow = window.matchMedia('(max-width: 767px)').matches;
        window.location.assign(narrow ? '/m' : target);
        return;
      }
      // openapi-fetch 已消费错误响应体，必须读 error；再调 response.json() 会因 body 已用而丢失服务端提示
      const serverError = error as { message?: string } | undefined;
      setError(serverError?.message ?? '登录失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  }

  // 子域根入口的静默会话判定期间只渲染中性壳，不闪登录表单。
  if (checkingSession) {
    return (
      <AuthShell title="登录" subtitle="" stageTestId="login-stage" brand={NEUTRAL_BRAND}>
        <div className="h-40" aria-hidden="true" />
      </AuthShell>
    );
  }

  if (tenantUnavailable) {
    return (
      <AuthShell
        title="企业不可用"
        subtitle=""
        stageTestId="login-stage"
        brand={NEUTRAL_BRAND}
        homeHref={mainSiteUrl ?? '/'}
      >
        <div className="space-y-3 text-sm text-muted-foreground">
          <p>该企业不存在或已停用，请联系平台运营。</p>
          {mainSiteUrl ? (
            <p>
              <a
                href={mainSiteUrl}
                className="font-medium text-link underline-offset-4 hover:underline"
              >
                返回主站
              </a>
            </p>
          ) : null}
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="登录"
      subtitle="登录你的企业空间"
      stageTestId="login-stage"
      brand={brand}
      homeHref={mainSiteUrl ?? '/'}
      joinHref={branding?.showJoinEntry ? '/join' : undefined}
      footer={
        platformMode ? (
          <p>
            还没有企业账号？{' '}
            <Link href="/register" className="font-medium text-link underline-offset-4 hover:underline">
              注册企业
            </Link>
          </p>
        ) : null
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <Label htmlFor="phone">手机号</Label>
          <Input
            id="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="请输入 11 位手机号"
            className="h-11"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">密码</Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              className="h-11 pr-10"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute inset-y-0 right-1 my-auto text-muted-foreground"
              aria-label={showPassword ? '隐藏密码' : '显示密码'}
              aria-pressed={showPassword}
              title={showPassword ? '隐藏密码' : '显示密码'}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="rememberMe"
            checked={rememberMe}
            onCheckedChange={(checked) => setRememberMe(checked === true)}
          />
          <Label htmlFor="rememberMe" className="text-sm">
            记住登录
          </Label>
        </div>

        <p className="text-xs text-muted-foreground">忘记密码请联系管理员重置。</p>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <Button
          type="submit"
          className="h-11 w-full bg-primary text-primary-foreground hover:bg-primary/90"
          disabled={submitting}
        >
          {submitting ? '登录中…' : '登录'}
        </Button>
      </form>
    </AuthShell>
  );
}
