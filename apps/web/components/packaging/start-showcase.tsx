'use client';

import * as React from 'react';
import {
  PACKAGING_DEFAULT_TEMPLATES,
  PACKAGING_UNIT_TYPE_LABELS,
  type PackagingUnitType,
} from '@mcc/shared';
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
import { DrawingView2D } from './drawing-view-2d';

const SHOWCASE: Array<{ unitType: PackagingUnitType; create: () => UnitDraft }> = [
  { unitType: 'PALLET', create: () => createPalletDraft() },
  { unitType: 'CRATE', create: createCrateDraft },
  { unitType: 'SKID', create: createSkidDraft },
  { unitType: 'FRAME', create: createFrameDraft },
  { unitType: 'DIVIDER', create: createDividerDraft },
  { unitType: 'DUNNAGE', create: createDunnageDraft },
  { unitType: 'STEEL_STRAP', create: createSteelStrapDraft },
  { unitType: 'EXPAK', create: () => createExpakDraft() },
];

interface StartShowcaseProps {
  onSelect: (unitType: PackagingUnitType, templateCode: string) => void;
}

// 新建欢迎态（product/包装设计.md R-包装设计-006 · 新建工作台 / design §9.2）：
// 整屏展示八类结构卡，卡片可点；点击即选中该类型当前模板并进入两列编辑态。
export function StartShowcase({ onSelect }: StartShowcaseProps): React.ReactElement {
  // 客户端挂载后才置 ready，供 E2E 等待 hydration 完成后再点卡片。
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => setReady(true), []);

  const items = React.useMemo(
    () =>
      SHOWCASE.map((item) => {
        const draft = item.create();
        const template = PACKAGING_DEFAULT_TEMPLATES.find(
          (candidate) => candidate.code === draft.templateCode,
        );
        return {
          unitType: item.unitType,
          label: PACKAGING_UNIT_TYPE_LABELS[item.unitType],
          templateCode: draft.templateCode,
          templateName: template?.name ?? draft.name,
          geometry: buildGeometryForUnit(draft),
        };
      }),
    [],
  );

  return (
    <div
      data-welcome-ready={ready ? 'true' : 'false'}
      className="scroll-area h-full min-h-0 overflow-y-auto overflow-x-hidden bg-background px-6 py-7"
    >
      <div className="mx-auto w-full max-w-[980px]">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-border pb-2">
          <h2 className="text-base font-semibold">可用包装结构</h2>
          <p className="text-wb-meta text-muted-foreground">点击下方结构卡片开始设计</p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <button
              key={item.unitType}
              type="button"
              onClick={() => onSelect(item.unitType, item.templateCode)}
              aria-label={`开始设计：${item.label} · ${item.templateName}`}
              className="group rounded-lg border border-border bg-card p-1.5 text-left transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
            >
              <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-muted/20">
                <DrawingView2D
                  geometry={item.geometry}
                  view="iso"
                  selectedIndex={-1}
                  mini
                  viewBox={{ x: 0, y: 0, width: 1000, height: 750 }}
                />
                <span className="absolute right-1.5 top-1.5 rounded bg-primary/10 px-1 py-0.5 text-[10px] font-medium text-primary">
                  系统
                </span>
              </div>
              <div className="px-1 pb-0.5 pt-1.5">
                <div className="truncate text-center text-wb-body font-medium">{item.label}</div>
                <div className="mt-0.5 truncate text-center text-wb-meta text-muted-foreground">
                  {item.templateName}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
