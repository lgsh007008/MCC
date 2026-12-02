import Link from 'next/link';
import {
  Boxes,
  Building2,
  Factory,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Reveal } from './reveal';
import { landingCard, landingCardInteractive } from './surfaces';

const CAPABILITIES: Array<{
  title: string;
  description: string;
  icon: LucideIcon;
}> = [
  { title: '订单管理', description: '成品销售单、明细与金额计算。', icon: ShoppingCart },
  { title: '客户档案', description: '客户信息、启用停用与累计下单量。', icon: Users },
  { title: '采购管理', description: '采购单、送货结算与采购入库。', icon: Truck },
  { title: '供应商档案', description: '供应商信息、启用停用与累计采购。', icon: Building2 },
  {
    title: '生产与库存',
    description: '生产批次、领用产出、库存估值与盘点。',
    icon: Factory,
  },
  { title: '财务收支', description: '资金流水、客户应收与供应商应付。', icon: Wallet },
];

// 能力区（product/落地页.md R-005 / design/落地页.md §6）：
// 2×3 能力卡 + 行业专属能力卡；行业能力只用静态文字与入口，不引入 3D。
export function HomeCapabilities(): React.ReactElement {
  return (
    <section id="capabilities" className="scroll-mt-24 border-t border-landing-line bg-landing-section">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <p className="text-xs font-medium tracking-[0.18em] text-link uppercase">
            Capabilities
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight md:text-3xl">能力按需组合</h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
            通用业务能力覆盖日常经营，行业专属能力按行业方案提供。
          </p>
        </Reveal>

        <div className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((item, index) => {
            const Icon = item.icon;
            return (
              <Reveal key={item.title} delay={index * 60}>
                <article className={`${landingCardInteractive} h-full p-5`}>
                  <span className="grid size-9 place-items-center rounded-md bg-primary/10 text-link">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-foreground">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.description}</p>
                </article>
              </Reveal>
            );
          })}
        </div>

        <Reveal className="mt-10" delay={120}>
          <div className={`${landingCard} flex flex-col gap-5 p-6 md:flex-row md:items-center md:justify-between`}>
            <div className="flex items-start gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-md bg-primary/10 text-link">
                <Boxes className="size-5" aria-hidden="true" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-foreground">包装设计</h3>
                  <span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-link">
                    已上线
                  </span>
                </div>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  参数化图纸、构件与料单同源；作为木包装行业方案提供。
                </p>
              </div>
            </div>
            <Link
              href="/solutions/wood-packaging"
              className="shrink-0 text-sm font-medium text-link underline-offset-4 hover:underline"
            >
              查看行业方案 →
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
