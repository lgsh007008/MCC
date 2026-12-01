import type { Metadata } from 'next';
import Link from 'next/link';
import { HomeChain } from '@/components/landing/home-chain';
import { HomeHero } from '@/components/landing/home-hero';
import { LandingHeader } from '@/components/landing/landing-header';
import { Reveal } from '@/components/landing/reveal';
import { SiteFooter } from '@/components/landing/site-footer';

// 商业化平台首页（product/落地页.md R-落地页-005 / design/落地页.md）：
// 公开单页，面向多行业企业；采用行业方案页的专业结构，但不放 3D 与在线试算器。
export const metadata: Metadata = {
  title: '合拍｜一个平台，装下每家企业自己的流程',
  description:
    '共用一套内核，业务按需开通；每家企业独立空间、独立流程，互不干扰。上线期免费，包装行业方案已上线。',
  openGraph: {
    title: '合拍｜一个平台，装下每家企业自己的流程',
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
  ['采购管理', '采购单、送货结算与采购入库。'],
  ['供应商档案', '供应商信息、启用停用与累计采购。'],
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
        <HomeHero />

        <section id="platform" className="scroll-mt-24 border-t border-border">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
            <Reveal>
              <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
                从接单到对账，一套系统走完
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
                流程按企业自己的做法配置，不必为了用系统去改流程。
              </p>
            </Reveal>
            <Reveal className="mt-10" delay={80}>
              <HomeChain />
            </Reveal>

            <Reveal className="mt-16 border-t border-border pt-12 md:mt-20" delay={80}>
              <h3 className="text-xl font-semibold tracking-tight md:text-2xl">
                一个平台，适配不同行业
              </h3>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
                内核始终可用，业务按企业开通，行业差异装进行业包——这就是平台能装下不同流程的原因。
              </p>
              <div className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-3">
                {PLATFORM_LAYERS.map((layer, index) => (
                  <article key={layer.title} className="border-t border-border pt-5">
                    <span className="text-landing-meta tabular-nums text-muted-foreground">
                      0{index + 1}
                    </span>
                    <h4 className="mt-2 text-lg font-medium">{layer.title}</h4>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      {layer.description}
                    </p>
                  </article>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        <section id="capabilities" className="scroll-mt-24 border-t border-border bg-muted/30">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
            <Reveal>
              <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">能力按需组合</h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
                通用业务能力覆盖日常经营，行业专属能力按行业方案提供。
              </p>
            </Reveal>

            <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <Reveal>
                <h3 className="text-sm font-medium text-muted-foreground">通用业务能力</h3>
                <div className="mt-4 divide-y divide-border border-y border-border">
                  {COMMON_CAPABILITIES.map(([title, description]) => (
                    <div key={title} className="flex flex-col gap-1 py-4 md:flex-row md:gap-6">
                      <p className="w-32 shrink-0 text-sm font-medium">{title}</p>
                      <p className="text-sm leading-6 text-muted-foreground">{description}</p>
                    </div>
                  ))}
                </div>
              </Reveal>

              <Reveal delay={80}>
                <h3 className="text-sm font-medium text-muted-foreground">行业专属能力</h3>
                <div className="mt-4 border-t border-border pt-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-base font-medium">包装设计</p>
                    <span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                      已上线
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">
                    参数化设计、2D / 3D 图纸、构件与料单同源，设计与出料口径一致。
                  </p>
                  <Link
                    href="/solutions/wood-packaging"
                    className="mt-4 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    查看行业方案 →
                  </Link>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        <section id="solutions" className="scroll-mt-24 border-t border-border">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
            <Reveal>
              <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">行业方案</h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
                包装行业方案已上线；其他行业按同一套方式接入，标为规划中。
              </p>
            </Reveal>
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              <Reveal>
                <article className="h-full rounded-landing-card border border-landing-line bg-landing-card p-6 shadow-landing-card">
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
              </Reveal>
              <Reveal delay={80}>
                <article className="h-full rounded-landing-card border border-dashed border-border p-6">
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
              </Reveal>
            </div>
          </div>
        </section>

        <section id="start" className="scroll-mt-24 border-t border-border bg-muted/30">
          <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
            <Reveal>
              <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">怎么开始</h2>
            </Reveal>
            <div className="mt-8 divide-y divide-border border-y border-border">
              {START_WAYS.map(([title, description]) => (
                <div key={title} className="flex flex-col gap-1 py-5 md:flex-row md:gap-8">
                  <p className="w-32 shrink-0 text-sm font-medium">{title}</p>
                  <p className="text-sm leading-6 text-muted-foreground">{description}</p>
                </div>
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
