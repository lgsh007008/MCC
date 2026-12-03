import { Archive, PackageCheck, Rocket, Wrench, type LucideIcon } from 'lucide-react';
import { Reveal } from './reveal';

const NODES: Array<{
  kind: 'asset' | 'debt' | 'result';
  title: string;
  subtitle: string;
  icon: LucideIcon;
}> = [
  {
    kind: 'asset',
    title: '原型',
    subtitle: '业务规则、流程、数据组织',
    icon: Archive,
  },
  {
    kind: 'asset',
    title: '现成底座',
    subtitle: '账号 / 权限 / 审计 / 部署',
    icon: PackageCheck,
  },
  {
    kind: 'debt',
    title: '技术负债',
    subtitle: '浏览器存储、无账号、无审计',
    icon: Wrench,
  },
  {
    kind: 'result',
    title: '正式系统',
    subtitle: '能交给真人用，以后能迭代',
    icon: Rocket,
  },
];

function OpSymbol({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <div className="flex shrink-0 items-center justify-center text-3xl font-bold text-muted-foreground md:text-4xl">
      {children}
    </div>
  );
}

function NodeCard({ node }: { node: (typeof NODES)[number] }): React.ReactElement {
  const Icon = node.icon;

  if (node.kind === 'result') {
    return (
      <div className="group flex flex-1 flex-col items-center justify-center rounded-card-lg bg-primary p-6 text-center text-primary-foreground shadow-card transition-all duration-300 hover:shadow-primary/20 lg:py-8">
        <Icon className="size-10" aria-hidden="true" />
        <p className="mt-6 text-xl font-bold leading-tight md:text-2xl">{node.title}</p>
        <p className="mt-2 text-sm leading-6 text-primary-foreground/80">{node.subtitle}</p>
      </div>
    );
  }

  // 减法项：灰卡 + 斜线划掉，不参与 hover 强调
  if (node.kind === 'debt') {
    return (
      <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden rounded-card-lg border border-dashed border-landing-line bg-landing-canvas p-6 text-center lg:py-8">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 h-px w-[150%] -translate-x-1/2 -translate-y-1/2 -rotate-[16deg] bg-destructive/45"
        />
        <Icon className="size-10 text-muted-foreground/60" aria-hidden="true" />
        <p className="mt-6 text-base font-semibold leading-tight text-muted-foreground">
          {node.title}
        </p>
        <p className="mt-2 text-xs leading-5 text-muted-foreground/70">{node.subtitle}</p>
      </div>
    );
  }

  return (
    <div className="group flex flex-1 flex-col items-center justify-center rounded-card-lg border border-primary/40 bg-primary/5 p-6 text-center shadow-sm transition-all duration-300 hover:border-primary hover:bg-primary/[0.12] hover:shadow-md hover:shadow-primary/5 lg:py-8">
      <Icon
        className="size-10 text-link transition-colors group-hover:text-primary"
        aria-hidden="true"
      />
      <p className="mt-6 text-base font-semibold leading-tight text-foreground">{node.title}</p>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{node.subtitle}</p>
    </div>
  );
}

export function HomeMethod(): React.ReactElement {
  return (
    <section
      id="method"
      className="scroll-mt-24 border-t border-landing-line bg-landing-section"
    >
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
            将美好落到地基上
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
            把业务搬进现成地基：保留你最懂的业务规则，加上现成底座，减掉撑不住的技术实现，得到能交给真人用的正式系统。
          </p>
        </Reveal>

        <Reveal>
          {/* 桌面端：一行公式 */}
          <div className="mt-10 hidden items-stretch gap-4 lg:flex">
            <NodeCard node={NODES[0]!} />
            <OpSymbol>+</OpSymbol>
            <NodeCard node={NODES[1]!} />
            <OpSymbol>−</OpSymbol>
            <NodeCard node={NODES[2]!} />
            <OpSymbol>=</OpSymbol>
            <NodeCard node={NODES[3]!} />
          </div>

          {/* 移动端：垂直堆叠 */}
          <div className="mt-10 flex flex-col gap-3 lg:hidden">
            <NodeCard node={NODES[0]!} />
            <OpSymbol>+</OpSymbol>
            <NodeCard node={NODES[1]!} />
            <OpSymbol>−</OpSymbol>
            <NodeCard node={NODES[2]!} />
            <OpSymbol>=</OpSymbol>
            <NodeCard node={NODES[3]!} />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
