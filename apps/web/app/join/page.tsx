'use client';

import * as React from 'react';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { joinSchema, type ApiSchemas } from '@mcc/shared';
import { Eye, EyeOff } from 'lucide-react';
import { AuthShell, type AuthShellBrand } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authSession } from '@/lib/auth/session';
import { defaultLandingPath } from '@/lib/nav';
import { api } from '@/lib/api';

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
// 公开页；有效邀请按租户品牌渲染 AuthShell，只读展示角色，表单为姓名 / 手机号 / 密码 / 确认密码。
// useSearchParams 在静态预渲染时需要 Suspense 边界（Next.js CSR bailout 要求）
export default function JoinPage(): React.ReactElement {
  return (
    <Suspense fallback={<JoinNeutralShell message="正在校验邀请链接…" />}>
      <JoinPageInner />
    </Suspense>
  );
}

function JoinNeutralShell({ message }: { message: string }): React.ReactElement {
  return (
    <AuthShell title="加入企业" subtitle="员工邀请加入" stageTestId="join-stage" brand={NEUTRAL_BRAND}>
      <p className="text-sm text-muted-foreground">{message}</p>
      <p className="mt-5 text-sm">
        <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          返回登录
        </Link>
      </p>
    </AuthShell>
  );
}

function JoinPageInner(): React.ReactElement {
  const searchParams = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';
  const [context, setContext] = React.useState<JoinContext | null>(null);
  const [status, setStatus] = React.useState<'loading' | 'invalid' | 'ready'>(
    token ? 'loading' : 'invalid',
  );
  const [username, setUsername] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!token) {
      setStatus('invalid');
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const { data, response } = await api.GET('/api/v1/auth/join-context', {
          params: { query: { token } },
        });
        if (cancelled) {
          return;
        }
        if (response.ok && data) {
          setContext(data);
          setStatus('ready');
        } else {
          setStatus('invalid');
        }
      } catch {
        if (!cancelled) {
          setStatus('invalid');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (status === 'loading') {
    return <JoinNeutralShell message="正在校验邀请链接…" />;
  }
  if (status === 'invalid' || !context) {
    return <JoinNeutralShell message={INVALID_MESSAGE} />;
  }

  const brand: AuthShellBrand = {
    displayName: context.displayName,
    logoUrl: context.logoUrl,
    loginTitle: '加入企业',
    loginSubtitle: context.loginSubtitle || context.displayName,
    rightPanelMode: context.rightPanelMode,
    rightPanelImageUrl: context.rightPanelImageUrl,
    featureBullets: context.featureBullets,
    footerText: context.footerText,
    supportPhone: context.supportPhone,
    supportEmail: context.supportEmail,
    browserTitle: context.browserTitle,
  };

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);

    const parsed = joinSchema.safeParse({
      token,
      username,
      phone,
      password,
      rememberMe: true,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? '输入不合法');
      return;
    }
    if (password !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: apiError, response } = await api.POST('/api/v1/auth/join', {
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
          defaultModuleKey: data.defaultModuleKey,
        });
        // 与服务端登录同口径：PC 按租户默认落地，移动 Web 进 /m
        const target = defaultLandingPath(
          authSession.defaultModuleKey(),
          authSession.permissions(),
          authSession.extensions(),
          authSession.menuSettings(),
        );
        const narrow = window.matchMedia('(max-width: 767px)').matches;
        window.location.assign(narrow ? '/m' : (target ?? '/admin'));
        return;
      }
      const serverError = apiError as { message?: string } | undefined;
      setError(serverError?.message ?? '加入失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="加入企业"
      subtitle={context.loginSubtitle || context.displayName}
      stageTestId="join-stage"
      brand={brand}
      footer={
        <p>
          已有账号？{' '}
          <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
            返回登录
          </Link>
        </p>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
          <span className="text-muted-foreground">加入角色：</span>
          <span className="font-medium">{context.roleName}</span>
        </div>
        <div className="space-y-2">
          <Label htmlFor="username">姓名</Label>
          <Input
            id="username"
            autoComplete="name"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="请输入姓名"
            className="h-11"
          />
        </div>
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
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="至少 8 位"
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
        <div className="space-y-2">
          <Label htmlFor="confirmPassword">确认密码</Label>
          <div className="relative">
            <Input
              id="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="再次输入密码"
              className="h-11 pr-10"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute inset-y-0 right-1 my-auto text-muted-foreground"
              aria-label={showConfirmPassword ? '隐藏确认密码' : '显示确认密码'}
              aria-pressed={showConfirmPassword}
              title={showConfirmPassword ? '隐藏确认密码' : '显示确认密码'}
              onClick={() => setShowConfirmPassword((v) => !v)}
            >
              {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </Button>
          </div>
        </div>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <Button
          type="submit"
          className="h-11 w-full bg-primary text-primary-foreground hover:bg-primary/90"
          disabled={submitting}
        >
          {submitting ? '加入中…' : '加入企业'}
        </Button>
      </form>
    </AuthShell>
  );
}
