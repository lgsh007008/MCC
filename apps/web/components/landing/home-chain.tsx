// 平台首页业务链路（product/落地页.md R-落地页-005 / design/落地页.md §6）：
// 接单 / 排产 / 交付 / 对账四段；桌面细线索引 + 编辑式条目 + 纯 DOM 流程小预览，
// 移动端纵向堆叠。只讲通用流程，不出现包装专属环节或 3D。
import { landingCard } from './surfaces';

const STEPS = [
  {
    no: '01',
    title: '接单',
    description: '客户、报价与订单进入同一处，价格与数量有据可查，不再散落在表格和聊天记录里。',
    nodes: ['客户', '报价', '订单'],
    preview: [
      { label: '客户', value: '已建档' },
      { label: '报价', value: '待确认' },
      { label: '订单', value: '已生成' },
    ],
  },
  {
    no: '02',
    title: '排产',
    description: '订单转成工单，按交期与产能排程，进度与报工随时可看。',
    nodes: ['工单', '排程', '报工'],
    preview: [
      { label: '工单', value: 'WO-00128' },
      { label: '排程', value: '3 道工序' },
      { label: '报工', value: '68%' },
    ],
  },
  {
    no: '03',
    title: '交付',
    description: '领料、生产、入库与出货串成一条链，库存随单据同步扣减。',
    nodes: ['领料', '入库', '出货'],
    preview: [
      { label: '领料', value: '已领用' },
      { label: '入库', value: '部分入库' },
      { label: '出货', value: '待出货' },
    ],
  },
  {
    no: '04',
    title: '对账',
    description: '应收应付与资金流水自动汇总，月底不必再手工核账。',
    nodes: ['应收', '回款', '报表'],
    preview: [
      { label: '应收', value: '12.6 万' },
      { label: '回款', value: '8.4 万' },
      { label: '报表', value: '本月' },
    ],
  },
] as const;

export function HomeChain(): React.ReactElement {
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)] lg:gap-16">
      <div className="hidden lg:block">
        <div className="sticky top-24 space-y-4">
          {STEPS.map((step) => (
            <div key={step.no} className="flex items-baseline gap-3">
              <span className="text-landing-meta tabular-nums text-muted-foreground">
                {step.no}
              </span>
              <span className="text-sm font-medium text-foreground">{step.title}</span>
            </div>
          ))}
        </div>
      </div>

      <div>
        {STEPS.map((step) => (
          <article
            key={step.no}
            className="grid gap-6 border-t border-landing-line py-8 first:border-t-0 first:pt-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,260px)] lg:items-start"
          >
            <div>
              <div className="flex items-baseline gap-3">
                <span className="text-landing-meta tabular-nums text-muted-foreground">
                  {step.no}
                </span>
                <h3 className="text-lg font-semibold tracking-tight md:text-xl">{step.title}</h3>
              </div>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base md:leading-7">
                {step.description}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {step.nodes.map((node, index) => (
                  <span key={node} className="inline-flex items-center gap-2">
                    {index > 0 ? (
                      <span aria-hidden="true" className="text-landing-line">
                        →
                      </span>
                    ) : null}
                    <span className="rounded-md border border-landing-line px-2 py-0.5">
                      {node}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            <div className="hidden lg:block">
              <div className={`${landingCard} p-4`}>
                <p className="text-landing-meta text-muted-foreground">流程预览</p>
                <dl className="mt-3 divide-y divide-landing-line">
                  {step.preview.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-baseline justify-between gap-3 py-2 text-xs"
                    >
                      <dt className="text-foreground">{row.label}</dt>
                      <dd className="text-muted-foreground">{row.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
