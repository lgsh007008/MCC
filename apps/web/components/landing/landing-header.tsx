'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';

// 落地页顶部（product/落地页.md R-落地页-001 / 004）：
// 紧凑悬浮卡片导航，品牌与锚点左对齐、CTA 靠右；滚动后略收缩并加深投影。
// 移动端保持现有行为：隐藏锚点，只保留品牌与登录 / 注册。
export function LandingHeader(): React.ReactElement {
  const [scrolled, setScrolled] = React.useState(false);

  React.useEffect(() => {
    const onScroll = (): void => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      data-scrolled={scrolled ? 'true' : 'false'}
      className="pointer-events-none sticky top-0 z-50 px-4 pt-3 md:px-6"
    >
      <div
        className={cn(
          'pointer-events-auto mx-auto flex w-full max-w-landing-nav items-center rounded-landing-nav border border-border',
          'transition-[height,background-color,box-shadow] duration-200 ease-out motion-reduce:transition-none',
          scrolled
            ? 'h-13 bg-landing-surface shadow-landing-nav-scrolled'
            : 'h-14 bg-landing-surface shadow-landing-nav',
        )}
      >
        <div className="flex min-w-0 items-center pl-3">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <Image
              src="/icon.svg"
              alt=""
              width={28}
              height={28}
              unoptimized
              className="size-7"
            />
            <span className="flex flex-col leading-tight">
              <span className="text-landing-brand font-semibold tracking-wide text-foreground">
                万木客
              </span>
              <span className="hidden text-landing-sub font-normal text-muted-foreground sm:block">
                包装全链路平台
              </span>
            </span>
          </Link>

          <nav aria-label="主导航" className="ml-5 hidden items-center gap-0.5 md:flex">
            <Link
              href="#chain"
              className="rounded-lg px-3 py-1.5 text-landing-nav text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              全链路
            </Link>
            <Link
              href="#products"
              className="rounded-lg px-3 py-1.5 text-landing-nav text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              产品
            </Link>
            <Link
              href="#workbench"
              className="rounded-lg px-3 py-1.5 text-landing-nav text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              在线体验
            </Link>
            <Link
              href="#features"
              className="rounded-lg px-3 py-1.5 text-landing-nav text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
            >
              能力
            </Link>
          </nav>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 pr-3">
          <Link
            href="/login"
            className="inline-flex h-10 items-center rounded-md px-4 text-sm text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
          >
            登录
          </Link>
          <Link
            href="/register"
            className="inline-flex h-10 items-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            免费注册
          </Link>
        </div>
      </div>
    </header>
  );
}
