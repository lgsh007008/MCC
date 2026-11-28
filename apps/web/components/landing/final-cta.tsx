import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

// 结尾 CTA（product/落地页.md R-落地页-001 / 004）：暖白浮层面板 + 品牌绿主按钮；
// 与悬浮导航同一套表面语言，不使用大面积主色。
export function FinalCta(): React.ReactElement {
  return (
    <section id="final-cta" className="bg-background">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-20">
        <div className="relative overflow-hidden rounded-landing-card border border-landing-line bg-landing-surface px-6 py-10 shadow-landing-card md:px-10 md:py-12">
          <div
            className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full border border-landing-line"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-32 -left-16 size-80 rounded-full border border-landing-line"
            aria-hidden="true"
          />

          <div className="relative flex flex-col items-start gap-7 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs font-medium tracking-[0.18em] text-primary uppercase">
                Start here
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-foreground md:text-4xl">
                从一个木箱、一块托盘开始。
              </h2>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">
                上线期免费，设计、出图、料单不收费；注册即可开始。
              </p>
            </div>
            <Link
              href="/register"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-primary px-7 text-base font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              免费注册
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
