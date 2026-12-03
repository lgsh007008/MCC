// 平台首页首屏（product/落地页.md R-落地页-005 / design/落地页.md §6）：
// 白底与悬浮导航保持一致；左侧主旨 + 信任要点；右侧为真实数据看板截图。
import Link from 'next/link';
import { Check } from 'lucide-react';
import { HomeStage } from './home-stage';

const TRUST_POINTS = ['保留你的业务规则', '补齐工程底座', '上线后可持续迭代'] as const;

export function HomeHero(): React.ReactElement {
  return (
    <section className="relative overflow-hidden border-b border-landing-line bg-background">
      {/* 网格点阵背景：radial-gradient 画 1px 圆点，间距 24px，透明度 3% */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: 'radial-gradient(circle, currentColor 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
        aria-hidden="true"
      />
      <div className="relative mx-auto grid w-full max-w-6xl gap-10 px-5 pb-16 pt-12 md:px-8 md:pb-24 md:pt-16 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-14">
        <div>
          <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight md:text-5xl">
            让 AI 原型变成<span className="text-link">能上线的产品</span>
          </h1>
          <p className="mt-5 max-w-xl text-pretty text-base leading-7 text-muted-foreground md:text-lg md:leading-8">
            把 VibeCoding 作品重建为在线多人访问且可持续迭代的正式产品。
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="#contact"
              className="inline-flex h-11 items-center rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              免费评估我的原型
            </Link>
            <Link
              href="/login"
              className="inline-flex h-11 items-center rounded-md border border-border px-6 text-sm text-foreground transition-colors hover:bg-muted/70"
            >
              登录
            </Link>
          </div>

          <ul className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
            {TRUST_POINTS.map((point) => (
              <li
                key={point}
                className="flex items-center gap-2 text-sm text-muted-foreground"
              >
                <span className="grid size-4 place-items-center rounded-full bg-primary/10 text-link">
                  <Check className="size-2.5" aria-hidden="true" />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:-mr-8 xl:-mr-12">
          <HomeStage />
        </div>
      </div>
    </section>
  );
}
