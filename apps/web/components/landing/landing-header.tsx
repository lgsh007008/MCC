'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';

// 主域公开页顶部（product/落地页.md R-005 / design/落地页.md §2）：
// 紧凑悬浮卡片导航，品牌与锚点左对齐、CTA 靠右；滚动后略收缩并加深投影。
// 移动端隐藏锚点，只保留品牌、登录与免费评估；租户落地页不使用本组件。
const NAV_ITEMS = [
  ['#why', '为什么'],
  ['#method', '怎么做'],
  ['#cases', '实际案例'],
  ['#process', '合作流程'],
] as const;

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
              width={32}
              height={32}
              unoptimized
              className="size-8"
            />
            <span className="text-landing-brand font-semibold tracking-wide text-foreground">
              合拍
            </span>
          </Link>

          <nav aria-label="主导航" className="ml-5 hidden items-center gap-0.5 md:flex">
            {NAV_ITEMS.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className="rounded-lg px-3 py-1.5 text-landing-nav text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
              >
                {label}
              </Link>
            ))}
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
            href="#contact"
            className="inline-flex h-10 items-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            免费评估
          </Link>
        </div>
      </div>
    </header>
  );
}
