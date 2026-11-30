import type { Metadata } from 'next';
import Link from 'next/link';
import { LandingHeader } from '@/components/landing/landing-header';
import { SiteFooter } from '@/components/landing/site-footer';

// 商业化平台首页（product/落地页.md R-落地页-005 / design/落地页.md）：
// 公开单页，面向多行业企业；不放 3D 与在线试算器，行业演示归 /solutions/wood-packaging。
export const metadata: Metadata = {
  title: '万木客｜一个平台，装下每家企业自己的流程',
  description:
    '共用一套内核，业务按需开通；每家企业独立空间、独立流程，互不干扰。上线期免费，包装行业方案已上线。',
  openGraph: {
    title: '万木客｜一个平台，装下每家企业自己的流程',
    description:
      '共用一套内核，业务按需开通；每家企业独立空间、独立流程，互不干扰。上线期免费。',
    type: 'website',
  },
};

const PLATFORM_LAYERS = [
  {
    title: '平台内核',
    description: '账号、租户、权限、审计与行业包，始终可用，不随业务模块启停。',
  },
  {
    title: '业务模块',
    description: '订单、客户、采购、供应商、生产与库存、财务，按企业开通，互不干扰。',
  },
  {
    title: '行业包',
    description: '把行业专属能力打包交付；同一个包可安装到多个企业，安装即开通。',
  },
] as const;

const COMMON_CAPABILITIES = [
  ['订单管理', '成品销售单、明细与金额计算。'],
  ['客户档案', '客户信息、启用停用与累计下单量。'],
  ['采购与供应商', '原木采购、送货结算与供应商档案。'],
  ['生产与库存', '生产批次、领用产出、库存估值与盘点。'],
  ['财务收支', '资金流水、客户应收与供应商应付。'],
] as const;

const START_WAYS = [
  ['自助注册', '用手机号注册企业，立即开通标准版，按需安装行业包。'],
  ['运营开通', '由平台运营协助开通租户、配置品牌与业务模块。'],
] as const;

export default function HomePage(): React.ReactElement {
  return (
    <div data-landing className="min-h-screen bg-background text-foreground">
      <LandingHeader mode="home" />
      <main>
        <section className="mx-auto w-full max-w-6xl px-5 pb-16 pt-14 md:px-8 md:pb-24 md:pt-20">
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
              上线期免费 · 注册即用
            </p>
            <h1 className="mt-5 text-3xl font-semibold leading-tight tracking-tight md:text-5xl">
              一个平台，装下每家企业自己的流程
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground md:text-lg md:leading-8">
              共用一套内核，业务按需开通；每家企业独立空间、独立流程，互不干扰。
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
        </section>

        <section id="platform" className="scroll-mt-24 border-t border-border bg-muted/30">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
            <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">一个平台，适配不同行业</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
              内核始终可用，业务按企业开通，行业差异装进行业包——这就是平台能装下不同流程的原因。
            </p>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {PLATFORM_LAYERS.map((layer, index) => (
                <article
                  key={layer.title}
                  className="rounded-xl border border-border bg-background p-6"
                >
                  <span className="text-xs font-medium text-muted-foreground">
                    0{index + 1}
                  </span>
                  <h3 className="mt-2 text-lg font-medium">{layer.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{layer.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="capabilities" className="scroll-mt-24">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
            <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">能力按需组合</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
              通用业务能力覆盖日常经营，行业专属能力按行业方案提供。
            </p>

            <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <div>
                <h3 className="text-sm font-medium text-muted-foreground">通用业务能力</h3>
                <div className="mt-4 divide-y divide-border border-y border-border">
                  {COMMON_CAPABILITIES.map(([title, description]) => (
                    <div key={title} className="flex flex-col gap-1 py-4 md:flex-row md:gap-6">
                      <p className="w-32 shrink-0 text-sm font-medium">{title}</p>
                      <p className="text-sm leading-6 text-muted-foreground">{description}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-medium text-muted-foreground">行业专属能力</h3>
                <div className="mt-4 rounded-xl border border-border bg-background p-6">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-base font-medium">包装设计</p>
                    <span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                      已上线
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">
                    托盘、木箱、围板、垫木、钢带箱的参数化设计，2D / 3D 图纸、构件与料单同源。
                  </p>
                  <Link
                    href="/solutions/wood-packaging"
                    className="mt-4 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    查看行业方案 →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="solutions" className="scroll-mt-24 border-t border-border bg-muted/30">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
            <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">行业方案</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
              包装行业方案已上线；其他行业按同一套方式接入，标为规划中。
            </p>
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              <article className="rounded-xl border border-border bg-background p-6">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-lg font-medium">木包装</h3>
                  <span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                    已上线
                  </span>
                </div>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">
                  从包装设计到订单、生产与出货，一套系统贯通。
                </p>
                <Link
                  href="/solutions/wood-packaging"
                  className="mt-4 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  查看木包装方案 →
                </Link>
              </article>
              <article className="rounded-xl border border-dashed border-border p-6">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-lg font-medium">更多行业</h3>
                  <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground">
                    规划中
                  </span>
                </div>
                <p className="mt-3 text-sm leading-6 text-muted-foreground">
                  按同一套内核与行业包方式接入，具体行业与时间以实际发布为准。
                </p>
              </article>
            </div>
          </div>
        </section>

        <section id="start" className="scroll-mt-24">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
            <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">怎么开始</h2>
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              {START_WAYS.map(([title, description]) => (
                <article key={title} className="rounded-xl border border-border bg-background p-6">
                  <h3 className="text-lg font-medium">{title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
                </article>
              ))}
            </div>
            <div className="mt-12 flex flex-col items-start gap-4 border-t border-border pt-10 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xl font-semibold tracking-tight md:text-2xl">
                  先注册，再按需开通
                </p>
                <p className="mt-2 text-sm text-muted-foreground">上线期免费，注册即用。</p>
              </div>
              <div className="flex flex-wrap gap-3">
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
              </div>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
