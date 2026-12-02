import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Reveal } from './reveal';
import { landingCard } from './surfaces';

function SolutionPreview(): React.ReactElement {
  return (
    <div className="flex h-full flex-col rounded-landing-card border border-landing-line bg-landing-canvas p-5">
      <div className="flex items-center justify-between text-landing-meta text-muted-foreground">
        <span>包装方案 · 静态示意</span>
        <span className="rounded-full border border-landing-line bg-background px-2 py-0.5">
          2D
        </span>
      </div>

      <svg
        viewBox="0 0 320 190"
        role="img"
        aria-label="包装方案静态示意"
        className="mt-4 h-auto w-full"
      >
        <rect
          x="34"
          y="38"
          width="180"
          height="112"
          rx="4"
          fill="var(--mcc-color-landing-card)"
          stroke="var(--mcc-color-landing-line)"
        />
        <rect
          x="58"
          y="58"
          width="132"
          height="20"
          rx="2"
          fill="none"
          stroke="var(--mcc-color-primary)"
          strokeOpacity="0.45"
        />
        <rect
          x="58"
          y="88"
          width="56"
          height="40"
          rx="2"
          fill="none"
          stroke="var(--mcc-color-landing-line)"
        />
        <rect
          x="124"
          y="88"
          width="66"
          height="40"
          rx="2"
          fill="none"
          stroke="var(--mcc-color-landing-line)"
        />
        <path
          d="M34 166h180M34 160v12M214 160v12"
          stroke="var(--mcc-color-landing-line)"
          strokeWidth="1"
        />
        <text x="34" y="182" fontSize="9" fill="var(--mcc-color-fg)" opacity="0.55">
          方案尺寸
        </text>
        <path
          d="M236 38v112M230 38h12M230 150h12"
          stroke="var(--mcc-color-landing-line)"
          strokeWidth="1"
        />
        <line
          x1="230"
          y1="48"
          x2="244"
          y2="48"
          stroke="var(--mcc-color-primary)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <line
          x1="230"
          y1="68"
          x2="244"
          y2="68"
          stroke="var(--mcc-color-primary)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <line
          x1="230"
          y1="88"
          x2="244"
          y2="88"
          stroke="var(--mcc-color-primary)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>

      <div className="mt-auto grid grid-cols-3 gap-2 pt-4 text-center text-xs text-muted-foreground">
        <span className="rounded-md border border-landing-line bg-background px-2 py-1.5">方案</span>
        <span className="rounded-md border border-landing-line bg-background px-2 py-1.5">图纸</span>
        <span className="rounded-md border border-landing-line bg-background px-2 py-1.5">料单</span>
      </div>
    </div>
  );
}

// 行业方案（product/落地页.md R-005 / design/落地页.md §6）：
// 分栏卡 + 静态 2D 示意；不使用 3D、木色模型或包装工作台组件。
export function HomeSolution(): React.ReactElement {
  return (
    <section id="solutions" className="scroll-mt-24 border-t border-landing-line bg-background">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <p className="text-xs font-medium tracking-[0.18em] text-link uppercase">
            Solutions
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight md:text-3xl">行业方案</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
            包装行业方案已上线；其他行业按同一套方式接入，标为规划中。
          </p>
        </Reveal>

        <div className="mt-9 grid gap-3 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <Reveal>
            <article className={`${landingCard} flex h-full flex-col p-6 md:p-8`}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xl font-semibold text-foreground">木包装</h3>
                <span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-link">
                  已上线
                </span>
              </div>
              <p className="mt-3 max-w-xl text-sm leading-7 text-muted-foreground">
                从包装设计到订单、生产与出货，一套系统贯通；参数化图纸、构件与料单同源。
              </p>
              <div className="mt-5 flex flex-wrap gap-1.5">
                {['方案设计', '图纸与料单', '订单与生产', '出货对账'].map((item) => (
                  <span
                    key={item}
                    className="rounded-full border border-landing-line bg-background px-2.5 py-1 text-xs text-muted-foreground"
                  >
                    {item}
                  </span>
                ))}
              </div>
              <Link
                href="/solutions/wood-packaging"
                className="mt-auto inline-flex items-center gap-2 pt-6 text-sm font-medium text-link underline-offset-4 hover:underline"
              >
                查看木包装方案
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </article>
          </Reveal>

          <Reveal delay={80}>
            <SolutionPreview />
          </Reveal>
        </div>

        <Reveal className="mt-3" delay={120}>
          <div className="flex flex-col gap-2 rounded-landing-card border border-dashed border-landing-line p-5 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-medium text-foreground">更多行业</h3>
              <span className="rounded-full border border-landing-line px-2.5 py-0.5 text-xs text-muted-foreground">
                规划中
              </span>
            </div>
            <p className="text-sm leading-6 text-muted-foreground">
              按同一套内核与行业包方式接入，具体行业与时间以实际发布为准。
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
