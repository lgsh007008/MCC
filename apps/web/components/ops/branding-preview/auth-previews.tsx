'use client';

import * as React from 'react';
import Link from 'next/link';
import { AuthShell, type AuthShellBrand } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { BrandingPreviewModel } from '@/lib/branding-form';

// 登录页 / 加入页只读预览（design/租户.md §7）：
// 桌面端复用真实 AuthShell，移动端用单列卡片示意；整体 inert，不提交、不跳转。

function toAuthBrand(model: BrandingPreviewModel): AuthShellBrand {
  return {
    displayName: model.displayName,
    logoUrl: model.logoUrl,
    loginTitle: model.loginTitle,
    loginSubtitle: model.loginSubtitle,
    rightPanelMode: model.rightPanelMode,
    rightPanelImageUrl: model.rightPanelImageUrl,
    featureBullets: model.featureBullets,
    footerText: model.footerText,
    supportPhone: model.supportPhone,
    supportEmail: model.supportEmail,
    browserTitle: model.browserTitle,
  };
}

function PreviewLogo({ model }: { model: BrandingPreviewModel }): React.ReactElement {
  if (model.logoUrl) {
    return <img src={model.logoUrl} alt="" className="size-10 rounded-md object-contain" />;
  }
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 font-semibold text-link">
      {model.displayName.slice(0, 1) || '企'}
    </span>
  );
}

function StaticLoginForm({ model }: { model: BrandingPreviewModel }): React.ReactElement {
  return (
    <form className="space-y-4" onSubmit={(event) => event.preventDefault()}>
      <div className="space-y-2">
        <Label htmlFor="preview-login-phone">手机号</Label>
        <Input
          id="preview-login-phone"
          readOnly
          tabIndex={-1}
          placeholder="请输入 11 位手机号"
          className="h-11"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="preview-login-password">密码</Label>
        <Input
          id="preview-login-password"
          readOnly
          tabIndex={-1}
          type="password"
          placeholder="请输入密码"
          className="h-11"
        />
      </div>
      <div className="flex items-center gap-2">
        <span aria-hidden className="size-4 rounded border border-input bg-background" />
        <span className="text-sm">记住登录</span>
      </div>
      <p className="text-xs text-muted-foreground">忘记密码请联系管理员重置。</p>
      <Button
        type="button"
        tabIndex={-1}
        className="h-11 w-full bg-primary text-primary-foreground hover:bg-primary/90"
      >
        登录
      </Button>
      {model.showJoinEntry ? (
        <p className="text-center text-xs text-muted-foreground">
          还没有企业账号？<span className="font-medium text-link">加入企业</span>
        </p>
      ) : null}
    </form>
  );
}

function StaticJoinForm(): React.ReactElement {
  return (
    <form className="space-y-4" onSubmit={(event) => event.preventDefault()}>
      <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
        <span className="text-muted-foreground">加入角色：</span>
        <span className="font-medium">管理员（示例）</span>
      </div>
      <div className="space-y-2">
        <Label htmlFor="preview-join-name">姓名</Label>
        <Input id="preview-join-name" readOnly tabIndex={-1} placeholder="请输入姓名" className="h-11" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="preview-join-phone">手机号</Label>
        <Input
          id="preview-join-phone"
          readOnly
          tabIndex={-1}
          placeholder="请输入 11 位手机号"
          className="h-11"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="preview-join-password">密码</Label>
        <Input
          id="preview-join-password"
          readOnly
          tabIndex={-1}
          type="password"
          placeholder="至少 8 位"
          className="h-11"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="preview-join-confirm">确认密码</Label>
        <Input
          id="preview-join-confirm"
          readOnly
          tabIndex={-1}
          type="password"
          placeholder="再次输入密码"
          className="h-11"
        />
      </div>
      <Button
        type="button"
        tabIndex={-1}
        className="h-11 w-full bg-primary text-primary-foreground hover:bg-primary/90"
      >
        加入企业
      </Button>
    </form>
  );
}

function MobileAuthCard({
  model,
  mode,
}: {
  model: BrandingPreviewModel;
  mode: 'login' | 'join';
}): React.ReactElement {
  return (
    <div
      data-testid={mode === 'login' ? 'branding-preview-login-mobile' : 'branding-preview-join-mobile'}
      className="mx-auto w-[390px] max-w-full rounded-[28px] border border-border bg-background p-5"
    >
      <div className="flex items-center gap-3">
        <PreviewLogo model={model} />
        <div className="min-w-0">
          <p className="truncate text-base font-semibold">
            {mode === 'login' ? model.loginTitle : '加入企业'}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {mode === 'login' ? model.loginSubtitle : model.displayName}
          </p>
        </div>
      </div>
      <div className="mt-5">
        {mode === 'login' ? <StaticLoginForm model={model} /> : <StaticJoinForm />}
      </div>
      <p className="mt-5 text-center text-[11px] text-muted-foreground">
        {model.footerText || `© ${new Date().getFullYear()} ${model.displayName}`}
        {' · 技术支持：合拍'}
      </p>
    </div>
  );
}

export function LoginPreview({
  model,
  device,
}: {
  model: BrandingPreviewModel;
  device: 'desktop' | 'mobile';
}): React.ReactElement {
  if (device === 'mobile') {
    return (
      <div inert={true}>
        <MobileAuthCard model={model} mode="login" />
      </div>
    );
  }
  return (
    <div data-testid="branding-preview-login" inert={true}>
      <AuthShell
        title="登录"
        subtitle="登录你的企业空间"
        stageTestId="branding-preview-login-stage"
        brand={toAuthBrand(model)}
        homeHref="#"
        joinHref={model.showJoinEntry ? '#join' : undefined}
        footer={
          model.showJoinEntry ? (
            <p>
              还没有企业账号？<span className="font-medium text-link">加入企业</span>
            </p>
          ) : null
        }
      >
        <StaticLoginForm model={model} />
      </AuthShell>
    </div>
  );
}

export function JoinPreview({
  model,
  device,
}: {
  model: BrandingPreviewModel;
  device: 'desktop' | 'mobile';
}): React.ReactElement {
  if (device === 'mobile') {
    return (
      <div inert={true}>
        <MobileAuthCard model={model} mode="join" />
      </div>
    );
  }
  return (
    <div data-testid="branding-preview-join" inert={true}>
      <AuthShell
        title="加入企业"
        subtitle={model.loginSubtitle || model.displayName}
        stageTestId="branding-preview-join-stage"
        brand={toAuthBrand(model)}
        homeHref="#"
        footer={
          <p>
            已有账号？<Link href="#" className="font-medium text-link underline-offset-4">返回登录</Link>
          </p>
        }
      >
        <StaticJoinForm />
      </AuthShell>
    </div>
  );
}
