'use client';

import * as React from 'react';
import {
  Building2Icon,
  FolderKanbanIcon,
  HandshakeIcon,
  LayoutDashboardIcon,
  LightbulbIcon,
  MessageSquareTextIcon,
} from 'lucide-react';
import {
  DashboardMetricCard,
  DonutChart,
  RankedBarChart,
  StageBarChart,
} from '@/components/group-standard/dashboard-charts';

// 团标看板演示：直接复用真实后台的纯展示图表组件（components/group-standard/dashboard-charts），
// 只把数据源换成演示数据；外层按平台布局（侧边栏 / 标签栏 / 主内容区）还原真实后台观感。

const METRIC_CARDS: ReadonlyArray<{ label: string; value: number; hint: string }> = [
  { label: '已发布', value: 12, hint: '已正式发布团标' },
  { label: '已立项', value: 28, hint: '协会批准立项' },
  { label: '储备选题', value: 46, hint: '选题规划池在库' },
  { label: '参编单位数', value: 137, hint: '累计参编单位' },
];

const STAGE_ITEMS = [
  { id: 'topic_planning', label: '选题规划中', count: 18 },
  { id: 'direct_invitation', label: '定向邀约中', count: 9 },
  { id: 'drafting', label: '起草中', count: 14 },
  { id: 'filing_review', label: '立项审核中', count: 7 },
  { id: 'public_invitation', label: '对外邀约中', count: 6 },
  { id: 'opinion_collection', label: '征求意见中', count: 8 },
  { id: 'submission_review', label: '送审报批中', count: 5 },
  { id: 'published', label: '对外宣发中', count: 12 },
];

const ASSOCIATION_ITEMS = [
  { id: 'a1', label: '中国标准化协会', count: 9, percentage: 32.1 },
  { id: 'a2', label: '中国通信标准化协会', count: 7, percentage: 25.0 },
  { id: 'a3', label: '中国机械工业联合会', count: 5, percentage: 17.9 },
  { id: 'a4', label: '中国电子技术标准化研究院', count: 4, percentage: 14.3 },
  { id: 'a5', label: '中国建筑材料联合会', count: 3, percentage: 10.7 },
];

const MEMBER_TYPE_ITEMS = [
  { id: 'enterprise', label: '企业', count: 68, percentage: 49.6 },
  { id: 'university', label: '高校', count: 26, percentage: 19.0 },
  { id: 'institute', label: '科研院所', count: 22, percentage: 16.1 },
  { id: 'association', label: '行业协会', count: 12, percentage: 8.8 },
  { id: 'testing', label: '检测机构', count: 9, percentage: 6.6 },
];

const TOP_MEMBERS = [
  { id: 'm1', label: '中国电子技术标准化研究院', sublabel: '科研院所', value: 96.5, display: '96.5' },
  { id: 'm2', label: '华东理工大学', sublabel: '高校', value: 88.2, display: '88.2' },
  { id: 'm3', label: '深圳海联智能科技', sublabel: '企业', value: 81.4, display: '81.4' },
  { id: 'm4', label: '上海精测检测技术', sublabel: '检测机构', value: 74.9, display: '74.9' },
  { id: 'm5', label: '广州标准研究院', sublabel: '科研院所', value: 69.3, display: '69.3' },
];

const SIDEBAR_GROUPS: ReadonlyArray<{
  label: string;
  items: ReadonlyArray<{ label: string; icon: typeof LayoutDashboardIcon; active?: boolean }>;
}> = [
  {
    label: '工作台',
    items: [{ label: '数据看板', icon: LayoutDashboardIcon, active: true }],
  },
  {
    label: '团标管理',
    items: [
      { label: '项目台账', icon: FolderKanbanIcon },
      { label: '选题规划', icon: LightbulbIcon },
      { label: '意见征集', icon: MessageSquareTextIcon },
      { label: '参编单位', icon: Building2Icon },
      { label: '归口协会', icon: HandshakeIcon },
    ],
  },
];

const OPEN_TABS = ['数据看板', '项目台账', '意见征集'] as const;

function ChartCard({
  title,
  subtitle,
  badge,
  className = '',
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <section className={`rounded-lg border border-border bg-card p-3 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold leading-tight">{title}</h2>
          {subtitle ? (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {badge ? (
          <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
            {badge}
          </span>
        ) : null}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}

/** 侧边栏：桌面显示，窄屏收起（与真实后台一致地退化为单区）。 */
function PlatformSidebar(): React.ReactElement {
  return (
    <aside className="hidden w-[184px] shrink-0 flex-col border-r border-border bg-muted/25 lg:flex">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3">
        <span className="grid size-6 place-items-center rounded bg-primary text-[11px] font-bold text-primary-foreground">
          合
        </span>
        <span className="truncate text-sm font-semibold">合拍</span>
      </div>
      <nav className="min-h-0 flex-1 overflow-hidden px-2 py-2">
        {SIDEBAR_GROUPS.map((group) => (
          <div key={group.label} className="mb-3">
            <p className="px-2 pb-1 text-[11px] font-medium text-muted-foreground">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.label}>
                    <span
                      className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-xs ${
                        item.active
                          ? 'bg-primary/10 font-medium text-primary'
                          : 'text-foreground/70'
                      }`}
                    >
                      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="flex shrink-0 items-center gap-2 border-t border-border px-3 py-2">
        <span className="grid size-6 place-items-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
          运
        </span>
        <span className="truncate text-[11px] text-muted-foreground">运营主管 · 管理组</span>
      </div>
    </aside>
  );
}

/** 顶部标签栏：模拟真实后台的多标签页。 */
function PlatformTabBar(): React.ReactElement {
  return (
    <div className="flex h-11 shrink-0 items-center gap-1 border-b border-border bg-background px-2">
      {OPEN_TABS.map((tab, index) => (
        <span
          key={tab}
          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs ${
            index === 0
              ? 'bg-muted font-medium text-foreground'
              : 'text-muted-foreground'
          }`}
        >
          <span
            className={`size-1.5 rounded-full ${index === 0 ? 'bg-primary' : 'bg-foreground/20'}`}
            aria-hidden="true"
          />
          {tab}
        </span>
      ))}
      <span className="ml-auto grid size-7 place-items-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
        运
      </span>
    </div>
  );
}

export function CaseGroupStandard(): React.ReactElement {
  return (
    <div className="flex h-full overflow-hidden bg-background">
      <PlatformSidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <PlatformTabBar />

        {/* 主内容区：与真实后台一致地不出现滚动条，内容按演示高度收口 */}
        <div className="min-h-0 flex-1 overflow-hidden bg-muted/10 p-3">
          <section className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            {METRIC_CARDS.map((card) => (
              <DashboardMetricCard
                key={card.label}
                label={card.label}
                value={card.value}
                hint={card.hint}
              />
            ))}
          </section>

          <div className="mt-2 grid gap-2 xl:grid-cols-5">
            <ChartCard
              title="项目进度概览"
              subtitle="按当前阶段统计项目数量"
              className="xl:col-span-3"
            >
              <StageBarChart items={STAGE_ITEMS} />
            </ChartCard>

            <ChartCard
              title="归口协会分布"
              subtitle="按协会统计已立项团体标准数量"
              badge="28项"
              className="hidden xl:col-span-2 xl:block"
            >
              <DonutChart
                items={ASSOCIATION_ITEMS}
                unit="项"
                emptyText="暂无已立项项目"
                ariaLabel={`归口协会分布：${ASSOCIATION_ITEMS.map((item) => `${item.label} ${item.count}项`).join('，')}`}
              />
            </ChartCard>

            <ChartCard
              title="参编单位贡献度 TOP5"
              subtitle="综合参编项目与意见提供评分"
              className="hidden xl:col-span-3 xl:block"
            >
              <RankedBarChart items={TOP_MEMBERS} emptyText="暂无参编单位" />
            </ChartCard>

            <ChartCard
              title="参编单位类型分布"
              subtitle="按单位类型统计参编单位数量"
              badge="137家"
              className="hidden xl:col-span-2 xl:block"
            >
              <DonutChart
                items={MEMBER_TYPE_ITEMS}
                unit="家"
                emptyText="暂无参编单位"
                ariaLabel={`参编单位类型分布：${MEMBER_TYPE_ITEMS.map((item) => `${item.label} ${item.count}家`).join('，')}`}
              />
            </ChartCard>
          </div>
        </div>
      </div>
    </div>
  );
}
