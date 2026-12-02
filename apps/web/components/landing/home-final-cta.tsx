import Link from 'next/link';
import { ArrowRight, Headphones, UserPlus, type LucideIcon } from 'lucide-react';
import { Reveal } from './reveal';
import { landingCardInteractive } from './surfaces';

const START_WAYS: Array<{
  title: string;
  description: string;
  icon: LucideIcon;
}> = [
  {
    title: '自助注册',
    description: '用手机号注册企业，立即开通标准版，按需安装行业包。',
    icon: UserPlus,
  },
  {
    title: '运营开通',
    description: '由平台运营协助开通租户、配置品牌与业务模块。',
    icon: Headphones,
  },
];

// 开通方式与结尾 CTA（product/落地页.md R-005 / design/落地页.md §6）：
// 两条路径卡 + 暖白浮层面板；移动端吸底 CTA 复用 sticky-cta。
export function HomeFinalCta(): React.ReactElement {
  return (
    <section id="start" className="scroll-mt-24 border-t border-landing-line bg-landing-section">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <p className="text-xs font-medium tracking-[0.18em] text-link uppercase">
            Start here
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight md:text-3xl">怎么开始</h2>
        </Reveal>

        <div className="mt-8 grid gap-3 md:grid-cols-2">
          {START_WAYS.map((item, index) => {
            const Icon = item.icon;
            return (
              <Reveal key={item.title} delay={index * 70}>
                <article className={`${landingCardInteractive} h-full p-5`}>
                  <div className="flex items-center justify-between">
                    <span className="grid size-9 place-items-center rounded-md bg-primary/10 text-link">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-landing-meta tabular-nums text-muted-foreground">
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-foreground">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {item.description}
                  </p>
                </article>
              </Reveal>
            );
          })}
        </div>

        <Reveal className="mt-10" delay={120}>
          <div
            id="final-cta"
            className="relative overflow-hidden rounded-landing-card border border-landing-line bg-landing-surface px-6 py-10 shadow-landing-card md:px-10 md:py-12"
          >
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
                <p className="text-xs font-medium tracking-[0.18em] text-link uppercase">
                  Get started
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-foreground md:text-4xl">
                  先注册，再按需开通
                </h2>
                <p className="mt-2 text-sm leading-7 text-muted-foreground">
                  上线期免费，注册即用；业务模块按企业需要逐步开通。
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/register"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-primary px-7 text-base font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  免费注册
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center justify-center rounded-md border border-landing-line px-6 text-base text-foreground transition-colors hover:bg-landing-section"
                >
                  登录
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
