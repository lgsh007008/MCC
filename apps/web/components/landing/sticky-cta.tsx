'use client';

import * as React from 'react';
import Link from 'next/link';

// 移动端底部固定 CTA（product/落地页.md R-005）：
// 首页为免费评估，行业方案页保留免费注册；页尾对应区块进入视口时隐藏。
export function StickyCta({
  mode = 'solution',
  targetId = 'final-cta',
}: {
  mode?: 'home' | 'solution';
  targetId?: string;
}): React.ReactElement {
  const [visible, setVisible] = React.useState(true);

  React.useEffect(() => {
    const target = document.getElementById(targetId);
    if (!target) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        setVisible(!entries.some((entry) => entry.isIntersecting));
      },
      { threshold: 0.2 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  const href = mode === 'home' ? '#contact' : '/register';
  const label = mode === 'home' ? '免费评估我的demo' : '免费注册企业';

  return (
    <div
      data-testid="sticky-cta"
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur md:hidden ${
        visible ? '' : 'hidden'
      }`}
    >
      <Link
        href={href}
        className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary text-base font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
      >
        {label}
      </Link>
    </div>
  );
}
