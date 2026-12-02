import Link from 'next/link';
import { Boxes, Layers, Package, type LucideIcon } from 'lucide-react';
import { HomeChain } from './home-chain';
import { Reveal } from './reveal';
import { landingCardInteractive } from './surfaces';

const LAYERS: Array<{
  no: string;
  title: string;
  description: string;
  icon: LucideIcon;
  items: readonly string[];
}> = [
  {
    no: '01',
    title: '平台内核',
    description: '账号、租户、权限、审计与行业包，始终可用，不随业务启停。',
    icon: Layers,
    items: ['账号', '租户', '权限', '审计', '行业包'],
  },
  {
    no: '02',
    title: '业务模块',
    description: '订单、客户、采购、供应商、生产与库存、财务，按企业开通。',
    icon: Boxes,
    items: ['订单', '客户', '采购', '供应商', '生产与库存', '财务'],
  },
  {
    no: '03',
    title: '行业包',
    description: '把行业专属能力打包交付；同一个包可安装到多个企业。',
    icon: Package,
    items: ['包装设计'],
  },
];

// 平台结构（product/落地页.md R-005 / design/落地页.md §6）：
// 三层结构卡 + 通用业务链路，复用落地页表面令牌，不出现 3D 与包装内容。
export function HomePlatform(): React.ReactElement {
  return (
    <section id="platform" className="scroll-mt-24 border-t border-landing-line bg-background">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <p className="text-xs font-medium tracking-[0.18em] text-link uppercase">Platform</p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight md:text-3xl">
            从接单到对账，一套系统走完
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
            流程按企业自己的做法配置，不必为了用系统去改流程。
          </p>
        </Reveal>

        <Reveal className="mt-10" delay={80}>
          <HomeChain />
        </Reveal>

        <Reveal className="mt-16 border-t border-landing-line pt-12 md:mt-20" delay={80}>
          <p className="text-xs font-medium tracking-[0.18em] text-link uppercase">
            Architecture
          </p>
          <h3 className="mt-3 text-xl font-semibold tracking-tight md:text-2xl">
            一个平台，适配不同行业
          </h3>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
            内核始终可用，业务按企业开通，行业差异装进行业包——这就是平台能装下不同流程的原因。
          </p>

          <div className="mt-8 grid gap-3 lg:grid-cols-3">
            {LAYERS.map((layer) => {
              const Icon = layer.icon;
              return (
                <article key={layer.title} className={`${landingCardInteractive} flex h-full flex-col p-5`}>
                  <div className="flex items-center justify-between">
                    <span className="grid size-9 place-items-center rounded-md bg-primary/10 text-link">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-landing-meta tabular-nums text-muted-foreground">
                      {layer.no}
                    </span>
                  </div>
                  <h4 className="mt-4 text-base font-semibold text-foreground">{layer.title}</h4>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{layer.description}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {layer.items.map((item) => (
                      <span
                        key={item}
                        className="rounded-full border border-landing-line bg-background px-2.5 py-1 text-xs text-muted-foreground"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                  {layer.title === '行业包' ? (
                    <Link
                      href="/solutions/wood-packaging"
                      className="mt-auto pt-4 text-sm font-medium text-link underline-offset-4 hover:underline"
                    >
                      查看行业方案 →
                    </Link>
                  ) : null}
                </article>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
