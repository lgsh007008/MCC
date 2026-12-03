'use client';

import Link from 'next/link';
import { TrophyIcon } from 'lucide-react';

// 团标数据看板图表组件（design/团标.md §8）：纯 SVG / CSS 实现，不引入图表库；
// 颜色只引用 --color-chart-* 令牌，卡片容器由页面按聚合页规范组装。

const CHART_BG = [
  'bg-chart-1',
  'bg-chart-2',
  'bg-chart-3',
  'bg-chart-4',
  'bg-chart-5',
  'bg-chart-6',
  'bg-chart-7',
  'bg-chart-8',
] as const;

const CHART_TEXT = [
  'text-chart-1',
  'text-chart-2',
  'text-chart-3',
  'text-chart-4',
  'text-chart-5',
  'text-chart-6',
  'text-chart-7',
  'text-chart-8',
] as const;

// 8 个阶段的固定配色，顺序与看板图片一致
const STAGE_COLOR_INDEX = [1, 2, 0, 4, 5, 1, 3, 0] as const;

function colorAt(index: number): { bg: string; text: string } {
  const safe = index % CHART_BG.length;
  return {
    bg: CHART_BG[safe] ?? CHART_BG[0],
    text: CHART_TEXT[safe] ?? CHART_TEXT[0],
  };
}

export interface DashboardMetricCardProps {
  label: string;
  value: number;
  hint: string;
}

export function DashboardMetricCard({
  label,
  value,
  hint,
}: DashboardMetricCardProps): React.ReactElement {
  return (
    <div className="relative overflow-hidden rounded-lg border border-border bg-card p-4">
      <span aria-hidden className="absolute left-0 top-0 h-10 w-1 rounded-r-full bg-primary" />
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-baseline gap-3">
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        <p className="min-w-0 text-xs text-muted-foreground">{hint}</p>
      </div>
    </div>
  );
}

export interface StageBarItem {
  id: string;
  label: string;
  count: number;
}

/** 项目阶段分布：横向条形图，浅灰轨道 + 彩色填条，右侧显示数量。 */
export function StageBarChart({ items }: { items: StageBarItem[] }): React.ReactElement {
  const max = Math.max(1, ...items.map((item) => item.count));
  return (
    <div className="space-y-2.5">
      {items.map((item, index) => (
        <div
          key={item.id}
          className="grid grid-cols-[5.5rem_minmax(0,1fr)_2rem] items-center gap-3"
        >
          <span className="truncate text-xs text-muted-foreground" title={item.label}>
            {item.label}
          </span>
          <div className="h-2.5 overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full rounded-full ${colorAt(STAGE_COLOR_INDEX[index] ?? index).bg}`}
              style={{ width: `${(item.count / max) * 100}%` }}
            />
          </div>
          <span className="text-right text-xs tabular-nums">{item.count}</span>
        </div>
      ))}
    </div>
  );
}

export interface DonutItem {
  id: string;
  label: string;
  count: number;
  percentage: number;
}

/** 环形图：扇区内显示名称与占比（小扇区只保留图例），右侧图例显示数量。 */
export function DonutChart({
  items,
  unit,
  emptyText,
  ariaLabel,
}: {
  items: DonutItem[];
  unit: string;
  emptyText: string;
  ariaLabel: string;
}): React.ReactElement {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  if (total <= 0) {
    return <p className="py-10 text-center text-xs text-muted-foreground">{emptyText}</p>;
  }

  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  let startFraction = 0;
  const segments = items
    .map((item, index) => ({ item, colorIndex: index }))
    .filter((entry) => entry.item.count > 0)
    .map((entry) => {
      const fraction = entry.item.count / total;
      const start = startFraction;
      startFraction += fraction;
      const midAngle = ((start + fraction / 2) * 360 - 90) * (Math.PI / 180);
      return {
        ...entry,
        fraction,
        length: Math.max(fraction * circumference - 1.5, 0.5),
        offset: start * circumference,
        labelX: 50 + radius * Math.cos(midAngle),
        labelY: 50 + radius * Math.sin(midAngle),
      };
    });

  return (
    <div className="flex items-center gap-4">
      <div className="relative size-44 shrink-0">
        <svg
          viewBox="0 0 100 100"
          className="size-full -rotate-90"
          role="img"
          aria-label={ariaLabel}
        >
          {segments.map((segment) => (
            <circle
              key={segment.item.id}
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              strokeWidth="18"
              stroke="currentColor"
              strokeDasharray={`${segment.length} ${circumference - segment.length}`}
              strokeDashoffset={-segment.offset}
              className={colorAt(segment.colorIndex).text}
            />
          ))}
        </svg>
        {segments.map((segment) => {
          if (segment.fraction < 0.08) {
            return null;
          }
          const percentage =
            segment.item.percentage || (segment.item.count / total) * 100;
          return (
            <div
              key={`label-${segment.item.id}`}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 text-center text-[10px] font-semibold leading-tight text-white"
              style={{ left: `${segment.labelX}%`, top: `${segment.labelY}%` }}
            >
              <p className="max-w-16 truncate" title={segment.item.label}>
                {segment.item.label}
              </p>
              <p className="font-normal text-white/90">{percentage.toFixed(1)}%</p>
            </div>
          );
        })}
      </div>
      <ul className="scroll-area max-h-44 min-w-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
        {items.map((item, index) => (
          <li key={item.id} className="flex items-center gap-2 text-xs">
            <span className={`size-2 shrink-0 rounded-full ${colorAt(index).bg}`} />
            <span className="min-w-0 flex-1 truncate" title={item.label}>
              {item.label}
            </span>
            <span className="shrink-0 tabular-nums text-muted-foreground">
              {item.count}
              {unit}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface RankedBarItem {
  id: string;
  label: string;
  sublabel: string;
  value: number;
  display: string;
}

/** 贡献度 TOP5：名次徽标 + 彩色排名条 + 分数。 */
export function RankedBarChart({
  items,
  emptyText,
}: {
  items: RankedBarItem[];
  emptyText: string;
}): React.ReactElement {
  if (items.length === 0) {
    return <p className="py-10 text-center text-xs text-muted-foreground">{emptyText}</p>;
  }
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <ol className="space-y-3">
      {items.map((item, index) => {
        const color = colorAt(index);
        return (
          <li key={item.id} className="flex items-center gap-3 text-sm">
            <span
              className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white ${color.bg}`}
            >
              {index + 1}
            </span>
            <span
              className="w-40 min-w-0 shrink-0 truncate"
              title={`${item.label}${item.sublabel ? `（${item.sublabel}）` : ''}`}
            >
              {item.label}
              {item.sublabel ? (
                <span className="ml-1 text-xs text-muted-foreground">（{item.sublabel}）</span>
              ) : null}
            </span>
            <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full ${color.bg}`}
                style={{ width: `${(item.value / max) * 100}%` }}
              />
            </div>
            <span className="flex w-14 shrink-0 items-center justify-end gap-1 tabular-nums">
              {item.display}
              <TrophyIcon aria-hidden className={`size-3.5 ${color.text}`} />
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export interface TimelineItem {
  id: string;
  projectId: string;
  projectName: string;
  stageLabel: string;
  changedAt: string;
}

/** 近期动态：时间轴，容器内上下滚动。 */
export function ActivityTimeline({
  items,
  emptyText,
}: {
  items: TimelineItem[];
  emptyText: string;
}): React.ReactElement {
  if (items.length === 0) {
    return <p className="py-10 text-center text-xs text-muted-foreground">{emptyText}</p>;
  }
  return (
    <ol className="scroll-area relative ml-1 max-h-[220px] space-y-3 overflow-y-auto border-l border-border pl-4 pr-2">
      {items.map((item, index) => (
        <li key={item.id} className="relative flex items-baseline gap-3 text-sm">
          <span
            aria-hidden
            className={`absolute -left-5 top-1.5 size-2 rounded-full ${colorAt(index).bg}`}
          />
          <time className="shrink-0 text-xs tabular-nums text-muted-foreground">
            {item.changedAt.slice(0, 10)}
          </time>
          <Link
            href={`/admin/group-standards/projects/${item.projectId}`}
            className="min-w-0 flex-1 text-foreground hover:text-primary hover:underline"
            title={item.projectName}
          >
            《{item.projectName}》进入『{item.stageLabel}』
          </Link>
        </li>
      ))}
    </ol>
  );
}
