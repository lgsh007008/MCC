'use client';

import { useQuery } from '@tanstack/react-query';
import { RefreshCwIcon } from 'lucide-react';
import {
  GROUP_STANDARD_MEMBER_TYPE_LABELS,
  GROUP_STANDARD_STAGE_LABELS,
  type GroupStandardMemberType,
  type GroupStandardStage,
  type ApiSchemas,
} from '@mcc/shared';
import {
  ActivityTimeline,
  DashboardMetricCard,
  DonutChart,
  RankedBarChart,
  StageBarChart,
} from '@/components/group-standard/dashboard-charts';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

// 团标数据看板（product/团标.md R-团标-001）：一次请求渲染全部区块，只读、无筛选与刷新按钮。
// 页面形态按平台聚合页模式：不设页面标题；指标卡按内容高度，其余区块占满剩余高度并在内容区滚动。
// 图表按 design/团标.md §8：纯 SVG / CSS，无图表库依赖。

type Dashboard = ApiSchemas['GroupStandardDashboardDto'];

const METRIC_CARDS: Array<{ key: keyof Dashboard['metrics']; label: string; hint: string }> = [
  { key: 'published', label: '已发布', hint: '已正式发布团标' },
  { key: 'established', label: '已立项', hint: '协会批准立项' },
  { key: 'reserveTopics', label: '储备选题', hint: '选题规划池在库' },
  { key: 'memberCount', label: '参编单位数', hint: '累计参编单位' },
];

export default function GroupStandardDashboardPage(): React.ReactElement {
  const query = useQuery({
    queryKey: ['group-standard-dashboard'],
    queryFn: async (): Promise<Dashboard> => {
      const { data, response } = await api.GET('/api/v1/group-standard/dashboard');
      if (!response.ok || !data) {
        throw new Error('加载失败');
      }
      return data;
    },
  });

  if (query.isPending) {
    return <p className="text-sm text-muted-foreground">加载中…</p>;
  }
  if (query.isError || !query.data) {
    return (
      <div className="flex items-center gap-3 text-sm text-destructive">
        <span>数据看板加载失败。</span>
        <Button type="button" variant="outline" onClick={() => void query.refetch()}>
          <RefreshCwIcon className="size-3.5" />
          重试
        </Button>
      </div>
    );
  }

  const data = query.data;
  const stageItems = data.stageDistribution.map((item) => ({
    id: item.stage,
    label: GROUP_STANDARD_STAGE_LABELS[item.stage as GroupStandardStage] ?? item.stage,
    count: item.count,
  }));
  const associationItems = data.associationDistribution.map((item) => ({
    id: item.associationId ?? 'other',
    label: item.name,
    count: item.count,
    percentage: item.percentage,
  }));
  const memberTypeItems = data.memberTypeDistribution.map((item) => ({
    id: item.type,
    label: GROUP_STANDARD_MEMBER_TYPE_LABELS[item.type as GroupStandardMemberType] ?? item.type,
    count: item.count,
    percentage: item.percentage,
  }));
  const topItems = data.topMembers.map((item) => ({
    id: item.id,
    label: item.name,
    sublabel: GROUP_STANDARD_MEMBER_TYPE_LABELS[item.type as GroupStandardMemberType] ?? item.type,
    value: item.score,
    display: item.score.toFixed(1),
  }));
  const timelineItems = data.recentActivities.map((item) => ({
    id: `${item.projectId}-${item.changedAt}`,
    projectId: item.projectId,
    projectName: item.projectName,
    stageLabel: item.stageLabel,
    changedAt: item.changedAt,
  }));

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <section className="grid shrink-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {METRIC_CARDS.map((card) => (
          <DashboardMetricCard
            key={card.key}
            label={card.label}
            value={data.metrics[card.key]}
            hint={card.hint}
          />
        ))}
      </section>

      <div className="scroll-area min-h-0 flex-1 overflow-y-auto">
        <div className="grid gap-3 xl:grid-cols-5">
          <ChartCard
            title="项目进度概览"
            subtitle="按当前阶段统计项目数量"
            className="xl:col-span-3"
          >
            <StageBarChart items={stageItems} />
          </ChartCard>

          <ChartCard
            title="归口协会分布"
            subtitle="按协会统计已立项团体标准数量"
            badge={`${data.metrics.established}项`}
            className="xl:col-span-2"
          >
            <DonutChart
              items={associationItems}
              unit="项"
              emptyText="暂无已立项项目"
              ariaLabel={`归口协会分布：${associationItems
                .map((item) => `${item.label} ${item.count}项`)
                .join('，')}`}
            />
          </ChartCard>

          <ChartCard
            title="参编单位贡献度 TOP5"
            subtitle="综合参编项目与意见提供评分"
            className="xl:col-span-3"
          >
            <RankedBarChart items={topItems} emptyText="暂无参编单位" />
          </ChartCard>

          <ChartCard
            title="参编单位类型分布"
            subtitle="按单位类型统计参编单位数量"
            badge={`${data.metrics.memberCount}家`}
            className="xl:col-span-2"
          >
            <DonutChart
              items={memberTypeItems}
              unit="家"
              emptyText="暂无参编单位"
              ariaLabel={`参编单位类型分布：${memberTypeItems
                .map((item) => `${item.label} ${item.count}家`)
                .join('，')}`}
            />
          </ChartCard>

          <ChartCard
            title="近期动态"
            subtitle="最近两周项目进展更新 · 支持上下滚动查看"
            className="xl:col-span-5"
          >
            <ActivityTimeline items={timelineItems} emptyText="近 14 天没有阶段变更" />
          </ChartCard>
        </div>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  badge,
  className,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <section className={cn('rounded-lg border border-border bg-card p-4', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p> : null}
        </div>
        {badge ? (
          <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
            {badge}
          </span>
        ) : null}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}
