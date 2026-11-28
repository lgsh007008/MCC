'use client';

import * as React from 'react';
import { resolveMaterialVisual, type PalletMaterialLike } from '@mcc/shared';

// 画布材料图例（design/包装设计.md §9.2）：只在 3D / 2D / 分屏显示，
// 用材料色块 + 名称解释当前单元用到的材料，避免用户猜颜色。
export function MaterialLegend({
  materials,
}: {
  materials: PalletMaterialLike[];
}): React.ReactElement | null {
  if (materials.length === 0) return null;
  return (
    <div
      data-testid="material-legend"
      className="pointer-events-none absolute bottom-2 left-3 z-10 flex max-w-[65%] flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border bg-card/90 px-2 py-1.5 text-wb-meta text-muted-foreground shadow-sm backdrop-blur"
    >
      {materials.map((material) => {
        const visual = resolveMaterialVisual(material);
        return (
          <span key={material.code} className="flex items-center gap-1">
            <span
              className="size-2.5 rounded-full border border-black/10"
              style={{ backgroundColor: visual.color }}
              aria-hidden
            />
            {material.name}
          </span>
        );
      })}
    </div>
  );
}
