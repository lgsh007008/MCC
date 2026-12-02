// 平台首页首屏（product/落地页.md R-落地页-005 / design/落地页.md §2）：
// 左侧徽标、主标题、说明与双 CTA；右侧通用业务界面的产品窗口舞台，不使用 3D 与包装素材。
import Link from 'next/link';
import { HomeStage } from './home-stage';

export function HomeHero(): React.ReactElement {
  return (
    <section className="relative overflow-hidden border-b border-landing-line bg-landing-section">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 pb-16 pt-14 md:px-8 md:pb-24 md:pt-20 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:items-center lg:gap-12">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium text-link">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
            上线期免费 · 注册即用
          </p>
          <h1 className="mt-5 text-3xl font-semibold leading-tight tracking-tight md:text-5xl">
            一个平台，装下每家企业自己的流程
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground md:text-lg md:leading-8">
            每家企业独立空间、独立流程；业务按需开通，共用一套内核统一升级。
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/register"
              className="inline-flex h-11 items-center rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              免费注册
            </Link>
            <Link
              href="/login"
              className="inline-flex h-11 items-center rounded-md border border-border px-6 text-sm text-foreground transition-colors hover:bg-muted/70"
            >
              登录
            </Link>
            <Link
              href="/solutions/wood-packaging"
              className="inline-flex h-11 items-center px-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              查看包装行业方案 →
            </Link>
          </div>
        </div>

        <div className="lg:-mr-8 xl:-mr-12">
          <HomeStage />
        </div>
      </div>
    </section>
  );
}
