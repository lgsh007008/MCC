import { Box, PackageCheck, Ruler, Timer, Wrench } from 'lucide-react';
import { Reveal } from './reveal';
import { landingCardInteractive } from './surfaces';

const PRODUCTS = [
  {
    name: '木箱',
    icon: Box,
    description: '普通木箱 G 型，内长 / 内宽 / 内高可调；图纸、构件与料单同步出。',
    status: '设计已上线',
  },
  {
    name: '托盘',
    icon: PackageCheck,
    description: '九墩块、纵梁、开槽、滑木、胶合板与四种翼式 / 可逆结构共九种，长宽可调。',
    status: '设计已上线',
  },
] as const;

const REASONS = [
  {
    icon: Ruler,
    title: '图纸准',
    description: '尺寸改一次，2D、3D 与料单同步重算，不再各画各的。',
  },
  {
    icon: Timer,
    title: '报价快',
    description: '构件和料单自动汇总，报价有依据，不用凭经验估。',
  },
  {
    icon: Wrench,
    title: '车间省',
    description: '下料清单直接给车间，少返工、少浪费。',
  },
] as const;

// 产品范围（product/落地页.md R-落地页-001）：木箱与托盘并列，避免只讲托盘。
export function ProductScope(): React.ReactElement {
  return (
    <section id="products" className="scroll-mt-20 bg-background">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-[0.18em] text-primary uppercase">
              Products
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-foreground md:text-4xl">
              木箱、托盘，都在一个平台里。
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              两样都是木质包装厂的主产品，设计和料单走同一套逻辑。
            </p>
          </div>
        </Reveal>

        <div className="mt-9 grid gap-3 sm:grid-cols-2">
          {PRODUCTS.map((item, index) => {
            const Icon = item.icon;
            return (
              <Reveal key={item.name} delay={index * 70}>
                <div className={`${landingCardInteractive} h-full p-6`}>
                  <div className="flex items-center justify-between">
                    <span className="grid size-10 place-items-center rounded-md bg-primary/10 text-primary">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-landing-sub text-primary">
                      {item.status}
                    </span>
                  </div>
                  <h3 className="mt-4 text-xl font-semibold text-foreground">{item.name}</h3>
                  <p className="mt-2 text-sm leading-7 text-muted-foreground">{item.description}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// 为什么从设计开始（product/落地页.md R-落地页-001）：
// 把战略翻译成厂老板关心的三笔账：图纸、报价、车间。
export function WhyDesign(): React.ReactElement {
  return (
    <section className="bg-landing-section">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-[0.18em] text-primary uppercase">
              Why design first
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-foreground md:text-4xl">
              为什么从设计开始？
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              设计是木包装的源头：图纸定了，料单、报价、下料才有着落。
            </p>
          </div>
        </Reveal>

        <div className="mt-9 grid gap-3 md:grid-cols-3">
          {REASONS.map((item, index) => {
            const Icon = item.icon;
            return (
              <Reveal key={item.title} delay={index * 70}>
                <div className={`${landingCardInteractive} h-full p-5`}>
                  <span className="grid size-9 place-items-center rounded-md bg-primary/10 text-primary">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-foreground">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.description}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
