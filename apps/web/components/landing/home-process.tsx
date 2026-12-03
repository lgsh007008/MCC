import { Fragment } from 'react';
import {
  ClipboardCheck,
  ListChecks,
  RefreshCw,
  Rocket,
  Check,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { Reveal } from './reveal';

// 四步只保留图标、编号、标题与 4 字关键词：长说明与下方分工块重复，已下沉。
const STEPS: Array<{
  no: string;
  title: string;
  keyword: string;
  icon: LucideIcon;
}> = [
  {
    no: '01',
    title: '评估',
    keyword: '摸清现状',
    icon: ClipboardCheck,
  },
  {
    no: '02',
    title: '确认范围',
    keyword: '对齐预期',
    icon: ListChecks,
  },
  {
    no: '03',
    title: '重建并上线',
    keyword: '正式可用',
    icon: Rocket,
  },
  {
    no: '04',
    title: '持续迭代',
    keyword: '随用随改',
    icon: RefreshCw,
  },
];

// 合作流程（product/落地页.md R-005 / design/落地页.md §6）：
// 横向时间线四步；下方分工块由一张卡片承载，左右 1 : 1 等宽等高。
// 左栏标题在上、说明在下，省出横向宽度；右栏用极淡主色底与左栏暖白形成对比。
const CUSTOMER_STEPS: Array<{ no: string; title: string; description: string }> = [
  {
    no: '01',
    title: '把原型或想法发我',
    description: '有原型发原型，没有原型用截图、表格、口头描述都行。',
  },
  {
    no: '02',
    title: '一起定先上什么',
    description: '哪些功能先上线、哪些放后面，我们一起排。',
  },
  {
    no: '03',
    title: '上线后直接用',
    description: '发现问题随时说，我来改，不用写需求文档。',
  },
];

// 部署与运维侧事项按含义分组：由我方统一兜底，客户不需要自备技术与环境。
const OWNER_GROUPS: Array<{ label: string; items: string[] }> = [
  { label: '上线环境', items: ['域名', '服务器', '备案', '部署'] },
  { label: '数据与安全', items: ['备份', '恢复', '账号权限', '数据迁移'] },
];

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

        {/* 移动端（lg 以下）：居中纵向时间线，图标、编号 + 标题、关键词沿中线对齐（R-005 / §6） */}
        <Reveal className="mt-8 flex flex-col items-center lg:hidden">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <Fragment key={step.no}>
                {index > 0 && (
                  <span aria-hidden="true" className="h-4 w-px bg-landing-line" />
                )}
                <div className="flex flex-col items-center text-center">
                  <span className="grid size-10 place-items-center rounded-full border border-primary/30 bg-background text-link shadow-landing-nav [box-shadow:var(--mcc-glow-primary)]">
                    <Icon className="size-[17px]" aria-hidden="true" />
                  </span>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="font-mono text-landing-meta tabular-nums text-link">
                      {step.no}
                    </span>
                    <span className="text-base font-semibold text-foreground">{step.title}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{step.keyword}</p>
                </div>
              </Fragment>
            );
          })}
        </Reveal>

        {/* 桌面（lg 及以上）：横向时间线，图标 + 编号 + 标题 + 关键词 */}
        <div className="relative mt-10 hidden lg:block">
          <div
            aria-hidden="true"
            className="absolute left-5 right-5 top-5 h-px bg-landing-line"
          />
          <div className="grid grid-cols-4 gap-8">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <Reveal key={step.no} delay={index * 60}>
                  <div className="relative">
                    <div className="flex items-center gap-3">
                      <span className="relative z-10 grid size-11 place-items-center rounded-full border border-primary/30 bg-background text-link shadow-landing-nav [box-shadow:var(--mcc-glow-primary)]">
                        <Icon className="size-[18px]" aria-hidden="true" />
                      </span>
                      <span className="font-mono text-landing-meta tabular-nums text-link">
                        {step.no}
                      </span>
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-foreground">{step.title}</h3>
                    <p className="mt-1.5 text-[13px] text-muted-foreground">{step.keyword}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>

        <Reveal delay={120}>
          <div className="mt-10 overflow-hidden rounded-card-lg border border-landing-line bg-landing-card shadow-soft md:mt-12">
            <div className="grid md:grid-cols-2">
              <div className="bg-landing-surface p-5 md:p-6">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary/10">
                    <UserRound className="size-3.5" aria-hidden="true" />
                  </span>
                  你需要做的
                </h3>
                <dl className="mt-4 space-y-4">
                  {CUSTOMER_STEPS.map((item) => (
                    <div key={item.no}>
                      <dt className="text-sm font-medium text-foreground">{item.title}</dt>
                      <dd className="mt-1 text-sm leading-6 text-muted-foreground">
                        {item.description}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="border-t border-landing-line bg-primary/[0.04] p-5 md:border-l md:border-t-0 md:p-6">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-primary">
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary/10">
                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                  </span>
                  其余交给我
                </h3>
                <div className="mt-4 space-y-5">
                  {OWNER_GROUPS.map((group) => (
                    <div key={group.label}>
                      <p className="text-xs text-muted-foreground/80">{group.label}</p>
                      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2">
                        {group.items.map((item) => (
                          <li
                            key={item}
                            className="flex items-center gap-1.5 text-sm text-foreground/85"
                          >
                            <Check className="size-3.5 shrink-0 text-link" aria-hidden="true" />
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="bg-landing-card px-5 py-6 text-center md:px-6 md:py-7">
              <p className="text-base font-medium text-foreground md:text-lg">
                <span
                  aria-hidden="true"
                  className="mr-1 font-serif text-2xl leading-none text-primary/25 [vertical-align:-0.1em]"
                >
                  “
                </span>
                <span className="text-link">你只管把业务说清楚</span>，其余我来。
                <span
                  aria-hidden="true"
                  className="ml-1 font-serif text-2xl leading-none text-primary/25 [vertical-align:-0.1em]"
                >
                  ”
                </span>
              </p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
