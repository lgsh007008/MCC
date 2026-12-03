'use client';

import * as React from 'react';
import { XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

// 远程搜索多选（design/平台布局.md §1.5）：用于数据量可能超过一页的关联选择。
// 受控组件：搜索词与分页由调用方接入接口，选项与已选项由调用方传入；已选值以标签展示。
// 适用于弹窗或表单内嵌，不弹浮层，避免弹窗套弹层。

export interface MultiSelectOption {
  value: string;
  label: string;
}

export function MultiSelect({
  values,
  onChange,
  options,
  selectedOptions = [],
  searchValue,
  onSearchChange,
  placeholder = '搜索…',
  emptyText = '无可选项',
  loading = false,
  hasMore = false,
  onLoadMore,
  disabled = false,
  ariaLabel,
  className,
}: {
  values: string[];
  onChange: (values: string[]) => void;
  options: MultiSelectOption[];
  selectedOptions?: MultiSelectOption[];
  searchValue: string;
  onSearchChange: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
  loading?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}): React.ReactElement {
  const merged = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const option of [...selectedOptions, ...options]) {
      map.set(option.value, option.label);
    }
    return map;
  }, [options, selectedOptions]);

  function toggle(value: string, checked: boolean): void {
    onChange(checked ? [...values, value] : values.filter((item) => item !== value));
  }

  return (
    <div
      className={cn('rounded-md border border-border', disabled ? 'opacity-60' : undefined, className)}
      aria-label={ariaLabel}
      role="group"
    >
      <Input
        value={searchValue}
        onChange={(event) => onSearchChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        aria-label={ariaLabel ? `${ariaLabel}搜索` : '搜索选项'}
        className="h-8 rounded-none border-0 border-b border-border bg-transparent focus-visible:ring-0"
      />
      {values.length > 0 ? (
        <div className="flex flex-wrap gap-1 border-b border-border p-2">
          {values.map((value) => {
            const label = merged.get(value) ?? value;
            return (
              <span
                key={value}
                className="inline-flex max-w-full items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-xs text-foreground"
              >
                <span className="truncate">{label}</span>
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`移除${label}`}
                  className="text-muted-foreground hover:text-foreground disabled:pointer-events-none"
                  onClick={() => toggle(value, false)}
                >
                  <XIcon className="size-3" />
                </button>
              </span>
            );
          })}
        </div>
      ) : null}
      <div className="max-h-40 overflow-y-auto p-1">
        {loading && options.length === 0 ? (
          <p className="p-2 text-xs text-muted-foreground">加载中…</p>
        ) : options.length === 0 ? (
          <p className="p-2 text-xs text-muted-foreground">{emptyText}</p>
        ) : (
          options.map((option) => {
            const checked = values.includes(option.value);
            return (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-muted"
              >
                <Checkbox
                  checked={checked}
                  disabled={disabled}
                  onCheckedChange={(next) => toggle(option.value, next === true)}
                />
                <span className="truncate">{option.label}</span>
              </label>
            );
          })
        )}
      </div>
      {hasMore ? (
        <div className="border-t border-border p-1 text-center">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={disabled || loading}
            onClick={onLoadMore}
          >
            {loading ? '加载中…' : '加载更多'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
