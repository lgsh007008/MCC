import { ArrowRight, CheckCircle2, Clock3 } from 'lucide-react';
import Link from 'next/link';
import { Reveal } from './reveal';

const STAGES = [
  {
    no: '01',
    name: '出方案',
    description: '选结构、定尺寸，2D / 3D、构件与料单同步出。',
    status: '已上线',
    core: false,
  },
  {
    no: '02',
    name: '接订单',
    description: '方案直接转报价与订单，不用重录一遍。',
    status: '规划中',
    core: false,
  },
  {
    no: '03',
    name: '做生产',
    description: '下料、领料、报工，按单走。下料是这条链路的核心。',
    status: '规划中',
    core: true,
  },
  {
    no: '04',
    name: '出货对账',
    description: '检验入库、出货、对账、成本，一笔清。',
    status: '规划中',
    core: false,
  },
] as const;

// 全链路愿景（product/落地页.md R-落地页-001）：
// 只讲方向与阶段，不把规划中的能力说成现状；已上线与规划中用标签区分。
export function ChainStory(): React.ReactElement {
  return (
    <section id="chain" className="scroll-mt-20 border-y border-border bg-muted/30">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-[0.18em] text-primary uppercase">
              From drawing to delivery
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-foreground md:text-4xl">
              一张包装图纸，走完四步。
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              现在是第一步已经能用；后面三步排在路线图上，上线一个标一个，不提前承诺。
            </p>
          </div>
        </Reveal>

        <ol className="mt-10 grid gap-3 md:mt-14 md:grid-cols-2 lg:grid-cols-4">
          {STAGES.map((stage, index) => {
            const live = stage.status === '已上线';
            return (
              <Reveal key={stage.no} delay={index * 70}>
                <li className="flex h-full flex-col rounded-lg border border-border bg-card p-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs tabular-nums text-primary">{stage.no}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${
                        live
                          ? 'bg-primary/10 text-primary'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {live ? (
                        <CheckCircle2 className="size-3" aria-hidden="true" />
                      ) : (
                        <Clock3 className="size-3" aria-hidden="true" />
                      )}
                      {stage.status}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold text-foreground">{stage.name}</h3>
                  <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">
                    {stage.description}
                  </p>
                  {stage.core ? (
                    <p className="mt-3 rounded-md bg-muted px-2 py-1 text-[11px] text-muted-foreground">
                      核心环节
                    </p>
                  ) : null}
                </li>
              </Reveal>
            );
          })}
        </ol>

        <div className="mt-8">
          <Link
            href="#workbench"
            className="inline-flex h-11 items-center gap-1.5 rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:border-primary/40"
          >
            先看已经能用的第一步：出方案
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
