'use client';

import * as React from 'react';
import {
  MinusIcon,
  PlusIcon,
  MaximizeIcon,
  BoxIcon,
} from 'lucide-react';
import { PALLET_DEFAULT_MATERIALS, type PackagingUnitType } from '@mcc/shared';
import { DrawingView2D, type PalletDrawingView } from '@/components/packaging/drawing-view-2d';
import { MaterialLegend } from '@/components/packaging/material-legend';
import { Viewer3D, type Viewer3DHandle } from '@/components/packaging/viewer-3d';
import {
  createCrateDraft,
  createDividerDraft,
  createDunnageDraft,
  createExpakDraft,
  createFrameDraft,
  createPalletDraft,
  createSkidDraft,
  createSteelStrapDraft,
  type UnitDraft,
} from '@/lib/packaging/document';
import { buildGeometryForUnit } from '@/lib/packaging/geometry';
import { fitViewBox, panViewBox, zoomViewBox, type ViewBox } from '@/lib/packaging/viewport';

// 包装方案演示：直接复用真实工作台的几何渲染组件（DrawingView2D / Viewer3D / MaterialLegend），
// 用真实结构工厂生成文档，因此切换结构、切换视图、缩放平移、点选构件都是真实交互。

const STRUCTURES: ReadonlyArray<{
  unitType: PackagingUnitType;
  label: string;
  create: () => UnitDraft;
}> = [
  { unitType: 'PALLET', label: '托盘', create: () => createPalletDraft() },
  { unitType: 'CRATE', label: '木箱', create: createCrateDraft },
  { unitType: 'SKID', label: '滑木箱', create: createSkidDraft },
  { unitType: 'FRAME', label: '框架箱', create: createFrameDraft },
  { unitType: 'DIVIDER', label: '围板', create: createDividerDraft },
  { unitType: 'DUNNAGE', label: '垫木', create: createDunnageDraft },
  { unitType: 'STEEL_STRAP', label: '钢带箱', create: createSteelStrapDraft },
  { unitType: 'EXPAK', label: 'ExPak 箱', create: () => createExpakDraft() },
];

type DemoView = PalletDrawingView | '3d';

const VIEWS: ReadonlyArray<{ value: DemoView; label: string }> = [
  { value: '3d', label: '3D' },
  { value: 'iso', label: '轴测' },
  { value: 'top', label: '俯视' },
  { value: 'front', label: '主视' },
  { value: 'side', label: '侧视' },
  { value: 'three', label: '三视图' },
];

export function CasePackaging(): React.ReactElement {
  const [structureIndex, setStructureIndex] = React.useState(0);
  const [view, setView] = React.useState<DemoView>('3d');
  const [selected, setSelected] = React.useState(-1);
  const [viewBox, setViewBox] = React.useState<ViewBox>(fitViewBox);
  const [explode, setExplode] = React.useState(0);
  const [reset3dToken, setReset3dToken] = React.useState(0);
  const viewer3dRef = React.useRef<Viewer3DHandle>(null);

  const structure = STRUCTURES[structureIndex] ?? STRUCTURES[0]!;
  const geometry = React.useMemo(() => buildGeometryForUnit(structure.create()), [structure]);

  const legendMaterials = React.useMemo(() => {
    const codes = new Set(geometry.pieces.map((piece) => piece.materialCode));
    return PALLET_DEFAULT_MATERIALS.filter((material) => codes.has(material.code));
  }, [geometry]);

  const canvasRef = React.useRef<HTMLDivElement>(null);
  const panRef = React.useRef<{
    x: number;
    y: number;
    width: number;
    height: number;
    viewBox: ViewBox;
  } | null>(null);

  function changeStructure(index: number): void {
    setStructureIndex(index);
    setSelected(-1);
    setViewBox(fitViewBox());
    setExplode(0);
  }

  function changeView(next: DemoView): void {
    setView(next);
    setSelected(-1);
    setViewBox(fitViewBox());
  }

  function handlePanStart(event: React.PointerEvent<HTMLDivElement>): void {
    if (view === '3d') return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, a')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    panRef.current = {
      x: event.clientX,
      y: event.clientY,
      width: rect.width,
      height: rect.height,
      viewBox,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePanMove(event: React.PointerEvent<HTMLDivElement>): void {
    const start = panRef.current;
    if (!start) return;
    const dx = ((event.clientX - start.x) / Math.max(1, start.width)) * start.viewBox.width;
    const dy = ((event.clientY - start.y) / Math.max(1, start.height)) * start.viewBox.height;
    setViewBox(panViewBox(start.viewBox, -dx, -dy));
  }

  function handlePanEnd(event: React.PointerEvent<HTMLDivElement>): void {
    panRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  return (
    <div className="flex h-full flex-col bg-background">
      {/* 结构切换（真实结构工厂） */}
      <div className="flex flex-wrap items-center gap-1 border-b border-border px-2.5 py-2">
        <span className="mr-1 text-xs text-muted-foreground">结构</span>
        {STRUCTURES.map((item, index) => {
          const active = index === structureIndex;
          return (
            <button
              key={item.unitType}
              type="button"
              onClick={() => changeStructure(index)}
              aria-pressed={active}
              className={`rounded-md px-2 py-1 text-xs transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* 视图切换 + 缩放 */}
      <div className="flex flex-wrap items-center gap-1 border-b border-border px-2.5 py-2">
        {VIEWS.map((item) => {
          const active = item.value === view;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => changeView(item.value)}
              aria-pressed={active}
              className={`rounded-md px-2 py-1 text-xs transition-colors ${
                active
                  ? 'bg-muted font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
              }`}
            >
              {item.label}
            </button>
          );
        })}

        <span className="ml-auto flex items-center gap-0.5">
          <button
            type="button"
            aria-label="缩小"
            onClick={() =>
              view === '3d'
                ? viewer3dRef.current?.zoom(0.83)
                : setViewBox((current) => zoomViewBox(current, 0.83))
            }
            className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <MinusIcon className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="复位"
            onClick={() =>
              view === '3d'
                ? setReset3dToken((value) => value + 1)
                : setViewBox(fitViewBox())
            }
            className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <MaximizeIcon className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="放大"
            onClick={() =>
              view === '3d'
                ? viewer3dRef.current?.zoom(1.2)
                : setViewBox((current) => zoomViewBox(current, 1.2))
            }
            className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <PlusIcon className="size-3.5" aria-hidden="true" />
          </button>
          {view === '3d' ? (
            <span className="ml-1 flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground">
              <BoxIcon className="size-3.5" aria-hidden="true" />
              爆炸
              <input
                type="range"
                min={0}
                max={100}
                value={explode}
                onChange={(event) => setExplode(Number(event.target.value))}
                aria-label="爆炸程度"
                className="h-1 w-16 accent-[var(--mcc-color-primary)]"
              />
            </span>
          ) : null}
        </span>
      </div>

      {/* 画布 */}
      <div
        ref={canvasRef}
        className="relative min-h-0 flex-1 overflow-hidden"
        onPointerDown={handlePanStart}
        onPointerMove={handlePanMove}
        onPointerUp={handlePanEnd}
      >
        {view === '3d' ? (
          <Viewer3D
            ref={viewer3dRef}
            geometry={geometry}
            selectedIndex={selected}
            onSelect={setSelected}
            materials={PALLET_DEFAULT_MATERIALS}
            explode={explode}
            resetToken={reset3dToken}
            autoRotate
            frameless
            className="h-full"
          />
        ) : (
          <div className="h-full w-full p-4">
            <DrawingView2D
              geometry={geometry}
              view={view}
              selectedIndex={selected}
              onSelect={setSelected}
              viewBox={viewBox}
              materials={PALLET_DEFAULT_MATERIALS}
            />
          </div>
        )}

        <MaterialLegend materials={legendMaterials} />
      </div>

      {/* 状态栏 */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border px-3 py-1.5 text-xs text-muted-foreground">
        <span className="tabular-nums">
          {geometry.L} × {geometry.W} × {geometry.H} mm · {geometry.pieces.length} 件构件
        </span>
        <span>{view === '3d' ? '拖动旋转 · 点击构件选中' : '拖拽平移 · 滚轮缩放 · 点击构件选中'}</span>
      </div>
    </div>
  );
}
