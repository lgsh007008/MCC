import { ClipboardCheck, ListChecks, RefreshCw, Rocket, type LucideIcon } from 'lucide-react';
import { Reveal } from './reveal';

const STEPS: Array<{
  no: string;
  title: string;
  description: string;
  icon: LucideIcon;
}> = [
  {
    no: '01',
    title: '评估',
    description: '看现有原型，判断哪些保留、哪些替换，给出上线所需的工作清单。',
    icon: ClipboardCheck,
  },
  {
    no: '02',
    title: '确认范围',
    description: '明确改造边界、交付内容与双方分工。',
    icon: ListChecks,
  },
  {
    no: '03',
    title: '重建并上线',
    description: '保留业务规则，替换技术实现，接入现成底座，完成部署与验收。',
    icon: Rocket,
  },
  {
    no: '04',
    title: '持续迭代',
    description: '上线后在同一底座上继续扩展功能。',
    icon: RefreshCw,
  },
];

// 合作流程（product/落地页.md R-005 / design/落地页.md §6）：
// 横向时间线四步，每步只保留图标、编号、标题与说明，不再挂产出标签。
export function HomeProcess(): React.ReactElement {
  return (
    <section id="process" className="scroll-mt-24 border-t border-landing-line bg-background">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">先评估，再决定</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
            不用先付费，先判断它离上线还差哪几步。
          </p>
        </Reveal>

        <div className="relative mt-10">
          <div
            aria-hidden="true"
            className="absolute left-5 right-5 top-5 hidden h-px bg-landing-line lg:block"
          />
          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <Reveal key={step.no} delay={index * 60}>
                  <div className="relative">
                    <div className="flex items-center gap-3">
                      <span className="relative z-10 grid size-10 place-items-center rounded-full border border-primary/30 bg-background text-link shadow-landing-nav [box-shadow:var(--mcc-glow-primary)]">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="font-mono text-landing-meta tabular-nums text-link">
                        {step.no}
                      </span>
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-foreground">{step.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.description}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
