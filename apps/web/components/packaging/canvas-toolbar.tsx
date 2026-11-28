'use client';

import * as React from 'react';
import { MinusIcon, PlusIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { PalletDrawingView } from './drawing-view-2d';

export type CanvasView =
  | 'three'
  | 'top'
  | 'front'
  | 'side'
  | 'iso'
  | '3d'
  | 'sheet'
  | 'split';

export type CanvasMode = '2d' | '3d' | 'sheet' | 'split';
export type CanvasDensity = 'wide' | 'compact' | 'narrow';

const MODE_OPTIONS: Array<{ value: CanvasMode; label: string }> = [
  { value: '2d', label: '2D' },
  { value: '3d', label: '3D' },
  { value: 'sheet', label: '图纸' },
  { value: 'split', label: '分屏' },
];

const VIEW_OPTIONS: Array<[PalletDrawingView, string]> = [
  ['three', '三视图'],
  ['top', '俯视'],
  ['front', '主视'],
  ['side', '侧视'],
  ['iso', '轴测'],
];

const VIEW_SELECT_OPTIONS = VIEW_OPTIONS.map(([value, label]) => ({ value, label }));

interface CanvasToolbarProps {
  mode: CanvasMode;
  drawingView: PalletDrawingView;
  info: string;
  /** 画布容器宽度档位：>=560 wide、280–559 compact、<280 narrow */
  density?: CanvasDensity;
  explode: number;
  onModeChange: (mode: CanvasMode) => void;
  onDrawingViewChange: (view: PalletDrawingView) => void;
  onExplodeChange: (value: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
}

// 画布视图栏（product/包装设计.md R-包装设计-006 · 画布 / design §9.2）：
// 画布内容的一部分（非浮卡）：2D / 3D / 图纸 / 分屏 + 2D 方向 + 尺寸信息 / 缩放 / 复位；
// 按画布容器宽度分档：宽画布单行；窄画布两行，2D 方向收进下拉，避免控件挤压与重叠。
export function CanvasToolbar({
  mode,
  drawingView,
  info,
  density = 'wide',
  explode,
  onModeChange,
  onDrawingViewChange,
  onExplodeChange,
  onZoomIn,
  onZoomOut,
  onReset,
}: CanvasToolbarProps): React.ReactElement {
  const is2D = mode === '2d';
  const canExplode = mode === '3d' || mode === 'split';
  const stacked = density !== 'wide';

  const modeGroup = (
    <div
      role="group"
      aria-label="画布模式"
      className="flex shrink-0 items-center gap-0.5 rounded-md bg-muted p-0.5"
    >
      {MODE_OPTIONS.map((option) => {
        const active = mode === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onModeChange(option.value)}
            aria-pressed={active}
            className={cn(
              'h-6 rounded text-wb-body transition-colors',
              density === 'narrow' ? 'px-1' : 'px-2',
              active
                ? 'bg-background font-semibold text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );

  const directionGroup = (
    <div role="group" aria-label="2D 视图方向" className="flex shrink-0 items-center gap-0.5">
      {VIEW_OPTIONS.map(([value, label]) => {
        const active = drawingView === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => onDrawingViewChange(value)}
            aria-pressed={active}
            className={cn(
              'flex h-7 items-center border-b-2 px-2 text-wb-body transition-colors',
              active
                ? 'border-primary font-semibold text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );

  const directionSelect = (
    <Select
      value={drawingView}
      onChange={(value) => onDrawingViewChange(value as PalletDrawingView)}
      options={VIEW_SELECT_OPTIONS}
      ariaLabel="2D 视图方向"
      className="h-7 w-20 shrink-0 text-wb-meta"
    />
  );

  const explodeControl = (
    <label
      className={cn(
        'flex items-center gap-1.5 text-wb-meta text-muted-foreground',
        density === 'narrow' ? 'min-w-0 flex-1' : 'shrink-0',
      )}
      title="拖动调节爆炸程度；双击「爆炸」在 0% / 100% 间切换"
    >
      <span
        className="cursor-pointer select-none"
        onDoubleClick={() => onExplodeChange(explode > 0 ? 0 : 100)}
      >
        爆炸
      </span>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={explode}
        onChange={(event) => onExplodeChange(Number(event.target.value))}
        aria-label="爆炸程度"
        className={cn(
          'h-1 accent-primary',
          density === 'narrow' ? 'min-w-12 flex-1' : 'w-20',
        )}
      />
      <span className="w-8 shrink-0 text-right tabular-nums">{explode}%</span>
    </label>
  );

  const infoText = info ? (
    <span
      className={cn(
        'min-w-0 truncate text-wb-meta text-muted-foreground',
        stacked ? 'flex-1' : 'max-w-[32vw]',
      )}
      title={info}
    >
      {info}
    </span>
  ) : null;

  const zoomGroup =
    mode === '2d' || mode === '3d' ? (
      <div className="flex shrink-0 items-center gap-0.5" role="group" aria-label="画布缩放">
        <Button size="icon-xs" variant="ghost" onClick={onZoomOut} aria-label="缩小">
          <MinusIcon />
        </Button>
        <Button size="icon-xs" variant="ghost" onClick={onZoomIn} aria-label="放大">
          <PlusIcon />
        </Button>
        <Button
          size="xs"
          variant="ghost"
          className="text-wb-meta"
          onClick={onReset}
          aria-label="复位视图"
        >
          复位
        </Button>
      </div>
    ) : mode === 'split' ? (
      <Button size="xs" variant="ghost" className="text-wb-meta" onClick={onReset} aria-label="复位视图">
        复位
      </Button>
    ) : null;

  if (!stacked) {
    return (
      <div
        data-testid="packaging-viewbar"
        className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-background px-3"
      >
        {modeGroup}
        {is2D ? (
          <>
            <span className="h-4 w-px shrink-0 bg-border" aria-hidden />
            {directionGroup}
          </>
        ) : null}
        <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2">
          {canExplode ? explodeControl : null}
          {infoText}
          {zoomGroup}
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="packaging-viewbar"
      className={cn(
        'flex shrink-0 flex-col gap-1 border-b border-border bg-background py-1.5',
        density === 'narrow' ? 'px-1.5' : 'px-2',
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2 overflow-x-auto">
        {modeGroup}
        <div className="ml-auto flex shrink-0 items-center gap-2">{zoomGroup}</div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2 overflow-x-auto">
        {is2D ? (density === 'narrow' ? directionSelect : directionGroup) : null}
        {canExplode ? explodeControl : null}
        {infoText}
      </div>
    </div>
  );
}
