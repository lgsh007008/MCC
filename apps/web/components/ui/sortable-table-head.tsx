'use client';

import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from 'lucide-react';
import { TableHead } from '@/components/ui/table';
import { cn } from '@/lib/utils';

// 列表页排序表头（design/平台布局.md §1.5）：
// 可排序列默认显示低对比双向箭头，避免用户必须先点击才知道哪些列可排序；
// 当前排序列改为单向箭头；禁用列不显示箭头，只用 title 说明原因。

interface SortableTableHeadProps<K extends string> {
  label: React.ReactNode;
  sortKey: K;
  activeKey: K;
  order: 'asc' | 'desc';
  onSort: (key: K) => void;
  align?: 'left' | 'right';
  disabled?: boolean;
  disabledHint?: string;
}

export function SortableTableHead<K extends string>({
  label,
  sortKey,
  activeKey,
  order,
  onSort,
  align = 'left',
  disabled = false,
  disabledHint,
}: SortableTableHeadProps<K>): React.ReactElement {
  const active = activeKey === sortKey;
  return (
    <TableHead
      aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn(align === 'right' && 'text-right')}
    >
      <button
        type="button"
        disabled={disabled}
        title={disabled ? disabledHint : undefined}
        className="group inline-flex items-center gap-1 transition-colors hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
        onClick={() => onSort(sortKey)}
      >
        {label}
        {disabled ? null : active ? (
          order === 'asc' ? (
            <ArrowUpIcon aria-hidden="true" className="size-3.5" />
          ) : (
            <ArrowDownIcon aria-hidden="true" className="size-3.5" />
          )
        ) : (
          <ArrowUpDownIcon
            aria-hidden="true"
            className="size-3.5 text-muted-foreground/50 transition-colors group-hover:text-muted-foreground"
          />
        )}
      </button>
    </TableHead>
  );
}
