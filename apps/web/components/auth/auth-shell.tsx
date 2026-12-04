'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTenantFavicon } from '@/lib/use-tenant-favicon';

export type AuthRightPanelMode = 'neutral' | 'image' | 'hidden';

export interface AuthShellBrand {
  displayName: string;
  logoUrl?: string | null;
  loginTitle?: string;
  loginSubtitle?: string;
  rightPanelMode: AuthRightPanelMode;
  rightPanelImageUrl?: string | null;
  featureBullets: readonly string[];
  footerText?: string;
  supportPhone?: string;
  supportEmail?: string;
  browserTitle?: string;
}

export interface AuthShellProps {
  title: string;
  subtitle: string;
  stageTestId: string;
  /** 表单与表单下方链接 */
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** 表单下方的轻量能力说明（主站平台卖点） */
  features?: readonly string[];
  /**
   * 租户品牌（R-租户-006）：传入时替换平台品牌、右栏与说明；
   * 不传保持主站行为（平台品牌 + 中性平台面板，不出现行业演示）。
   */
  brand?: AuthShellBrand;
  /** 「加入企业」入口地址；传入时显示该入口（租户开启加入入口时） */
  joinHref?: string;
  /** 主域「返回首页」的目标，默认 `/`；租户子域不渲染返回首页 */
  homeHref?: string;
  /** 「技术支持：合拍」链接，默认 `/`；租户子域传主站地址 */
  supportHref?: string;
  /** 是否渲染「返回首页」；主域 true，租户子域 false */
  showHomeLink?: boolean;
}

// 租户 logo：有地址用图片，否则用企业显示名首字占位（R-租户-006 回退口径）
function BrandLogo({
  brand,
  className,
}: {
  brand: AuthShellBrand;
  className: string;
}): React.ReactElement {
  if (brand.logoUrl) {
    return (
      // 图片上传不在本次范围，路径 / URL 由运营填写，故不走 next/image 的域名白名单
      <img
        src={brand.logoUrl}
        alt=""
        className={cn('shrink-0 rounded-md object-cover', className)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center rounded-md bg-primary/10 font-semibold text-link',
        className,
      )}
    >
      {brand.displayName.trim().slice(0, 1) || '企'}
    </span>
  );
}

// 右栏「中性品牌」：logo + 企业名 + 欢迎语，不使用平台 3D 与包装行业文案
function NeutralBrandPanel({ brand }: { brand: AuthShellBrand }): React.ReactElement {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-5 rounded-xl border border-border bg-background/70 px-8 py-12 text-center">
      <BrandLogo brand={brand} className="size-16 text-2xl" />
      <div>
        <p className="text-lg font-semibold text-foreground">
          {brand.displayName || '企业账号'}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {brand.displayName ? `欢迎使用 ${brand.displayName}` : '欢迎登录'}
        </p>
      </div>
    </div>
  );
}

// 右栏「自定义图片」：未配置图片时回退中性品牌
function BrandImagePanel({ brand }: { brand: AuthShellBrand }): React.ReactElement {
  if (!brand.rightPanelImageUrl) {
    return <NeutralBrandPanel brand={brand} />;
  }
  return (
    <img
      src={brand.rightPanelImageUrl}
      alt={brand.displayName ? `${brand.displayName} 登录页图片` : ''}
      className="w-full rounded-lg border border-border object-cover"
    />
  );
}

// 手机端顶部小卡：按右栏策略显示中性品牌 / 图片 / 隐藏
function BrandMobileCard({ brand }: { brand: AuthShellBrand }): React.ReactElement | null {
  if (brand.rightPanelMode === 'hidden') {
    return null;
  }
  if (brand.rightPanelMode === 'image' && brand.rightPanelImageUrl) {
    return (
      <div className="mt-6 overflow-hidden rounded-lg border border-border bg-muted/40 lg:hidden">
        <img
          src={brand.rightPanelImageUrl}
          alt={brand.displayName ? `${brand.displayName} 登录页图片` : ''}
          className="h-24 w-full object-cover"
        />
      </div>
    );
  }
  return (
    <div className="mt-6 flex items-center gap-3 overflow-hidden rounded-lg border border-border bg-muted/40 p-3 lg:hidden">
      <BrandLogo brand={brand} className="size-10 text-base" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {brand.displayName || '企业账号'}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {brand.displayName ? `欢迎使用 ${brand.displayName}` : '欢迎登录'}
        </p>
      </div>
    </div>
  );
}

// 主站中性平台面板（R-落地页-005 / design/落地页.md §8）：
// 平台 logo + 定位句 + 三条能力短语 + 极淡分层装饰；不出现 3D 与包装行业素材。
const PLATFORM_POINTS = [
  '每家企业独立空间，数据互不可见',
  '业务按需开通，不用就不出现',
  '共用一套内核，统一升级',
] as const;

function PlatformPanel({ testId }: { testId?: string }): React.ReactElement {
  return (
    <div
      data-testid={testId}
      className="mx-auto flex w-full max-w-lg flex-col items-center gap-6 text-center"
    >
      <Image src="/icon.svg" alt="" width={56} height={56} unoptimized className="size-14" />
      <div>
        <p className="text-2xl font-semibold tracking-tight text-foreground">合拍</p>
        <p className="mt-3 text-base font-medium text-foreground">
          一个平台，装下每家企业自己的流程
        </p>
      </div>
      <ul className="w-full max-w-sm space-y-2.5 border-t border-border pt-5 text-left text-sm leading-6 text-muted-foreground">
        {PLATFORM_POINTS.map((item) => (
          <li key={item} className="flex gap-2">
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
            {item}
          </li>
        ))}
      </ul>
      <div aria-hidden="true" className="flex w-full max-w-sm flex-col gap-1.5 opacity-40">
        <span className="h-1.5 w-full rounded-full bg-border" />
        <span className="mx-auto h-1.5 w-4/5 rounded-full bg-border" />
        <span className="mx-auto h-1.5 w-3/5 rounded-full bg-border" />
      </div>
    </div>
  );
}

// 登录 / 注册 / 加入共用外壳（design/账号与权限.md §7、design/落地页.md §8）：
// 全浅色；桌面左表单，主站右栏为中性平台面板，手机表单优先。
// 传 brand 时按租户品牌渲染（R-租户-006），右栏三态；两端都不加载 3D。
export function AuthShell({
  title,
  subtitle,
  stageTestId,
  children,
  footer,
  features = [],
  brand,
  joinHref,
  homeHref = '/',
  supportHref = '/',
  showHomeLink = true,
}: AuthShellProps): React.ReactElement {
  // 浏览器标题：有租户浏览器标题时在客户端覆盖（R-租户-006 显示位置）
  React.useEffect(() => {
    if (brand?.browserTitle) {
      document.title = brand.browserTitle;
    }
  }, [brand?.browserTitle]);

  useTenantFavicon(brand?.logoUrl);

  const showAside = !brand || brand.rightPanelMode !== 'hidden';
  const resolvedTitle = brand ? brand.loginTitle?.trim() || '登录' : title;
  const resolvedSubtitle = brand ? (brand.loginSubtitle ?? '') : subtitle;
  const resolvedFeatures = brand ? brand.featureBullets : features;

  return (
    <main
      data-landing
      className={cn(
        'min-h-screen bg-background text-foreground',
        showAside
          ? 'lg:grid lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)]'
          : 'lg:mx-auto lg:max-w-[640px]',
      )}
    >
      <section className="flex min-h-screen flex-col px-5 py-6 md:px-10 lg:px-12 lg:py-10">
        <div className="flex items-center justify-between">
          {brand ? (
            <div className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
              <BrandLogo brand={brand} className="size-8 text-sm" />
              <span className="truncate">{brand.displayName || '企业账号'}</span>
            </div>
          ) : (
            <Link
              href={homeHref}
              className="flex items-center gap-2.5 text-sm font-semibold text-foreground"
            >
              <Image src="/icon.svg" alt="" width={32} height={32} unoptimized className="size-8" />
              合拍
            </Link>
          )}
          {!brand && showHomeLink ? (
            <Link
              href={homeHref}
              className="inline-flex h-11 items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              返回首页
            </Link>
          ) : null}
        </div>

        {brand ? <BrandMobileCard brand={brand} /> : null}

        <div className="mx-auto flex w-full max-w-sm flex-col pb-8 pt-6 lg:my-auto lg:py-0">
          <h1 className="text-2xl font-semibold tracking-tight">{resolvedTitle}</h1>
          {resolvedSubtitle ? (
            <p className="mt-1 text-sm text-muted-foreground">{resolvedSubtitle}</p>
          ) : null}

          <div className="mt-7">{children}</div>

          {footer ? (
            <div className="mt-5 text-center text-sm text-muted-foreground">{footer}</div>
          ) : null}

          {joinHref ? (
            <div className="mt-3 flex items-center justify-center gap-4 text-sm text-muted-foreground">
              <Link
                href={joinHref}
                className="font-medium text-link underline-offset-4 hover:underline"
              >
                加入企业（需邀请链接）
              </Link>
            </div>
          ) : null}

          {resolvedFeatures.length > 0 ? (
            <ul className="mt-8 space-y-2.5 border-t border-border pt-5 text-xs leading-5 text-muted-foreground">
              {resolvedFeatures.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {brand ? (
          <footer className="mt-6 space-y-1 text-[11px] leading-5 text-muted-foreground">
            {brand.footerText ? <p>{brand.footerText}</p> : null}
            <a
              href={supportHref}
              target="_blank"
              rel="noreferrer"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              技术支持：合拍
            </a>
            {brand.supportPhone || brand.supportEmail ? (
              <p className="flex flex-wrap gap-x-3">
                {brand.supportPhone ? <span>客服电话：{brand.supportPhone}</span> : null}
                {brand.supportEmail ? <span>客服邮箱：{brand.supportEmail}</span> : null}
              </p>
            ) : null}
          </footer>
        ) : (
          <p className="hidden items-center gap-3 text-[11px] text-muted-foreground lg:flex">
            <span>© 2026 合拍</span>
            <a
              href={supportHref}
              target="_blank"
              rel="noreferrer"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              技术支持：合拍
            </a>
          </p>
        )}
      </section>

      {showAside ? (
        <aside className="hidden border-l border-border bg-muted lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-center lg:px-8 lg:py-10 xl:px-12">
          <div className="mx-auto w-full max-w-2xl">
            {brand ? (
              brand.rightPanelMode === 'image' ? (
                <BrandImagePanel brand={brand} />
              ) : (
                <NeutralBrandPanel brand={brand} />
              )
            ) : (
              <PlatformPanel testId={stageTestId} />
            )}
          </div>
        </aside>
      ) : null}
    </main>
  );
}
