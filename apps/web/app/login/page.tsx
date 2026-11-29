'use client';

import * as React from 'react';
import Link from 'next/link';
import { loginSchema } from '@mcc/shared';
import { Eye, EyeOff } from 'lucide-react';
import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authSession } from '@/lib/auth/session';
import { defaultLandingPath } from '@/lib/nav';
import { api } from '@/lib/api';

// 登录页（product/账号与权限.md R-账号与权限-001 / design/账号与权限.md §7）：
// 与注册页共用 AuthShell；桌面左表单、右 3D 画布，手机表单优先。
// 字段、校验、记住登录与成功后分流保持不变。
export default function LoginPage(): React.ReactElement {
  const [phone, setPhone] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [rememberMe, setRememberMe] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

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
          permissions: data.permissions,
          role: data.role,
          mustChangePassword: data.mustChangePassword,
          defaultModuleKey: data.defaultModuleKey,
        });
        // 两端共用登录页：窄屏进移动 Web 入口；宽屏按租户默认落地模块进入，未配置则进首页。
        const target = defaultLandingPath(
          authSession.defaultModuleKey(),
          authSession.permissions(),
          authSession.extensions(),
        );
        const narrow = window.matchMedia('(max-width: 767px)').matches;
        window.location.assign(narrow ? '/m' : (target ?? '/admin'));
        return;
      }
      // openapi-fetch 已消费错误响应体，必须读 error；再调 response.json() 会因 body 已用而丢失服务端提示
      const serverError = error as { message?: string } | undefined;
      setError(serverError?.message ?? '登录失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      title="登录"
      subtitle="万木客 · 包装全链路平台"
      stageTestId="login-stage"
      footer={
        <p>
          还没有企业账号？{' '}
          <Link href="/register" className="font-medium text-primary underline-offset-4 hover:underline">
            注册企业
          </Link>
        </p>
      }
      features={[
        '参数化 2D / 3D，改尺寸即时重算',
        '构件与料单同源，减少手工统计',
        '方案保存、版本与出图，一个工作台完成',
      ]}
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
