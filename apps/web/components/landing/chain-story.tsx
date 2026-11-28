'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { DrawingView2D } from '@/components/packaging/drawing-view-2d';
import { buildDemoPallet } from '@/lib/landing/demo';
import { cn } from '@/lib/utils';
import { Reveal } from './reveal';

const STEPS = [
  {
    no: '01',
    name: '出方案',
    description: '选结构、定尺寸，2D / 3D、构件与料单同步出。',
    status: '已上线',
    core: false,
    preview: 'drawing',
  },
  {
    no: '02',
    name: '接订单',
    description: '方案直接转报价与订单，不用重录一遍。',
    status: '规划中',
    core: false,
    preview: 'quote',
  },
  {
    no: '03',
    name: '做生产',
    description: '下料、领料、报工，按单走。',
    status: '规划中',
    core: true,
    preview: 'production',
  },
  {
    no: '04',
    name: '出货对账',
    description: '检验入库、出货、对账、成本，一笔清。',
    status: '规划中',
    core: false,
    preview: 'shipment',
  },
] as const;

type Step = (typeof STEPS)[number];

const QUOTE_ROWS = [
  { label: '报价单', value: '按图纸带出' },
  { label: '销售订单', value: '方案直接转' },
  { label: '交期', value: '按工序倒排' },
] as const;

const SHIPMENT_ROWS = [
  { label: '检验入库', value: '按批次' },
  { label: '出货单', value: '按订单' },
  { label: '对账 / 成本', value: '一笔清' },
] as const;

function StatusBadge({ live }: { live: boolean }): React.ReactElement {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-landing-meta',
        live ? 'text-primary' : 'text-muted-foreground',
      )}
    >
      <span
        className={cn('size-1.5 rounded-full', live ? 'bg-primary' : 'bg-muted-foreground/40')}
        aria-hidden="true"
      />
      {live ? '已上线' : '规划中'}
    </span>
  );
}

function FlowRows({
  rows,
}: {
  rows: ReadonlyArray<{ label: string; value: string }>;
}): React.ReactElement {
  return (
    <dl className="divide-y divide-landing-line">
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
          <dt className="text-foreground">{row.label}</dt>
          <dd className="text-muted-foreground">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function StepPreview({
  preview,
  demo,
}: {
  preview: Step['preview'];
  demo: ReturnType<typeof buildDemoPallet>;
}): React.ReactElement {
  if (preview === 'drawing') {
    const { geometry } = demo;
    return (
      <div>
        <div className="overflow-hidden rounded-md bg-landing-canvas p-2">
          <div className="aspect-[16/9] w-full">
            <DrawingView2D
              geometry={geometry}
              view="iso"
              selectedIndex={-1}
              mini
              viewBox={{ x: 0, y: 0, width: 1000, height: 560 }}
            />
          </div>
        </div>
        <p className="mt-3 font-mono text-landing-meta tabular-nums text-muted-foreground">
          {geometry.L} × {geometry.W} × {geometry.H} mm
          <span className="px-1.5 text-muted-foreground/40">·</span>
          {geometry.pieces.length} 件构件
          <span className="px-1.5 text-muted-foreground/40">·</span>
          2D / 3D 同源
        </p>
      </div>
    );
  }

  if (preview === 'quote') {
    return <FlowRows rows={QUOTE_ROWS} />;
  }

  if (preview === 'production') {
    return (
      <div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
          {['下料', '领料', '报工'].map((item, index) => (
            <React.Fragment key={item}>
              {index > 0 ? (
                <span className="h-px w-5 bg-landing-line" aria-hidden="true" />
              ) : null}
              <span
                className={cn(
                  'inline-flex items-center gap-1.5',
                  index === 0 ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    index === 0 ? 'bg-primary' : 'bg-muted-foreground/30',
                  )}
                  aria-hidden="true"
                />
                {item}
              </span>
            </React.Fragment>
          ))}
        </div>
        <p className="mt-3 text-landing-meta text-muted-foreground">
          下料清单直接给车间，按单领料、按工序报工。
        </p>
      </div>
    );
  }

  return <FlowRows rows={SHIPMENT_ROWS} />;
}

function StepContent({
  step,
  demo,
  active,
}: {
  step: Step;
  demo: ReturnType<typeof buildDemoPallet>;
  active: boolean;
}): React.ReactElement {
  const live = step.status === '已上线';
  return (
    <div
      className={cn(
        'border-t border-landing-line pt-7 pb-9 lg:border-t-0 lg:border-l lg:py-14 lg:pl-8',
        active ? 'lg:border-primary/40' : 'lg:border-landing-line',
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="font-mono text-xs tabular-nums text-primary">{step.no}</span>
        <h3 className="text-xl font-semibold tracking-tight text-foreground md:text-2xl">
          {step.name}
        </h3>
        <StatusBadge live={live} />
        {step.core ? (
          <span className="inline-flex items-center gap-1.5 text-landing-meta text-primary">
            <span className="size-1 rounded-full bg-primary" aria-hidden="true" />
            核心环节
          </span>
        ) : null}
      </div>
      <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">{step.description}</p>
      <div className="mt-6 max-w-xl">
        <StepPreview preview={step.preview} demo={demo} />
      </div>
    </div>
  );
}

// 全链路叙事（product/落地页.md R-落地页-001 / 003）：
// 一条轨道 + 一张图纸：左列为细线编号索引，右列为分隔线编辑式条目；
// 只有第 01 段的图纸保留画布容器，其余流程用文字与细线表达，不使用卡片。
// 桌面为滚动叙事，手机与减弱动效下退化为纵向堆叠。
export function ChainStory(): React.ReactElement {
  const [active, setActive] = React.useState(0);
  const [reduced, setReduced] = React.useState(false);
  const panelRefs = React.useRef<Array<HTMLDivElement | null>>([]);

  const demo = React.useMemo(() => buildDemoPallet('block', 1200, 800), []);

  React.useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = (): void => setReduced(motion.matches);
    sync();
    motion.addEventListener('change', sync);
    return () => motion.removeEventListener('change', sync);
  }, []);

  React.useEffect(() => {
    if (reduced) {
      return;
    }
    const panels = panelRefs.current.filter((panel): panel is HTMLDivElement => panel !== null);
    if (!panels.length) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }
          const index = panels.indexOf(entry.target as HTMLDivElement);
          if (index >= 0) {
            setActive(index);
          }
        }
      },
      { rootMargin: '-45% 0px -45% 0px', threshold: 0 },
    );
    panels.forEach((panel) => observer.observe(panel));
    return () => observer.disconnect();
  }, [reduced]);

  const scrollToStep = (index: number): void => {
    panelRefs.current[index]?.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'center',
    });
  };

  return (
    <section id="chain" className="scroll-mt-20 bg-landing-section">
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

        <div className="mt-10 lg:mt-14 lg:grid lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
          <div className="hidden lg:block">
            <div className="lg:sticky lg:top-28">
              <ol data-testid="chain-steps" className="border-l border-landing-line">
                {STEPS.map((step, index) => {
                  const current = active === index;
                  return (
                    <li key={step.no}>
                      <button
                        type="button"
                        data-testid={`chain-step-${step.no}`}
                        data-active={current ? 'true' : 'false'}
                        aria-current={current ? 'step' : undefined}
                        onClick={() => scrollToStep(index)}
                        className={cn(
                          'relative flex w-full items-center gap-3 py-3 pl-4 text-left transition-colors',
                          current
                            ? 'text-foreground'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {current ? (
                          <span
                            className="absolute -left-px top-1/2 h-6 w-px -translate-y-1/2 bg-primary"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span
                          className={cn(
                            'font-mono text-xs tabular-nums',
                            current ? 'text-primary' : 'text-muted-foreground',
                          )}
                        >
                          {step.no}
                        </span>
                        <span className="text-sm font-medium">{step.name}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <Link
                href="#workbench"
                className="mt-5 inline-flex items-center gap-1.5 pl-4 text-sm font-medium text-primary transition-colors hover:text-primary-hover"
              >
                先看已经能用的第一步：出方案
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div data-testid="chain-panels">
            {STEPS.map((step, index) => (
              <div
                key={step.no}
                ref={(element) => {
                  panelRefs.current[index] = element;
                }}
                data-testid={`chain-panel-${step.no}`}
                data-active={active === index ? 'true' : 'false'}
              >
                <StepContent step={step} demo={demo} active={active === index} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
