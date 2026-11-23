'use client';

import * as React from 'react';
import { PALLET_TEMPLATE_OPTIONS } from '@mcc/shared';
import { DrawingView2D } from '@/components/packaging/drawing-view-2d';
import {
  DEMO_CRATE_DEFAULTS,
  buildDemoCrate,
  buildDemoPallet,
  type DemoProduct,
  type DemoTemplate,
} from '@/lib/landing/demo';

// 模板画廊（product/落地页.md R-落地页-002）：
// 托盘五种结构 + 木箱 G 型并排展示，点击后带入下方迷你工作台。
export function TemplateGallery({
  product,
  selected,
  onSelect,
  onSelectCrate,
}: {
  product: DemoProduct;
  selected: DemoTemplate;
  onSelect: (value: DemoTemplate) => void;
  onSelectCrate: () => void;
}): React.ReactElement {
  const palletPreviews = React.useMemo(
    () =>
      PALLET_TEMPLATE_OPTIONS.map((option) => ({
        option,
        demo: buildDemoPallet(
          option.value,
          option.defaultLengthMm,
          option.defaultWidthMm,
        ),
      })),
    [],
  );
  const cratePreview = React.useMemo(
    () =>
      buildDemoCrate(
        DEMO_CRATE_DEFAULTS.innerLengthMm,
        DEMO_CRATE_DEFAULTS.innerWidthMm,
        DEMO_CRATE_DEFAULTS.innerHeightMm,
      ),
    [],
  );

  return (
    <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
      {palletPreviews.map(({ option, demo }) => {
        const active = product === 'pallet' && option.value === selected;
        return (
          <button
            key={option.value}
            type="button"
            data-testid={`gallery-${option.value}`}
            aria-pressed={active}
            onClick={() => onSelect(option.value)}
            className={`rounded-lg border p-2.5 text-left transition-colors ${
              active
                ? 'border-primary bg-primary/5'
                : 'border-border bg-card hover:border-primary/40'
            }`}
          >
            <div className="aspect-[4/3] w-full rounded-md bg-muted/50 p-1.5">
              <DrawingView2D
                geometry={demo.geometry}
                view="iso"
                selectedIndex={-1}
                mini
                viewBox={{ x: 0, y: 0, width: 1000, height: 560 }}
              />
            </div>
            <p className="mt-2 text-xs font-medium text-foreground">{option.label}</p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
              {option.defaultLengthMm} × {option.defaultWidthMm} mm
            </p>
          </button>
        );
      })}

      <button
        type="button"
        data-testid="gallery-crate"
        aria-pressed={product === 'crate'}
        onClick={onSelectCrate}
        className={`rounded-lg border p-2.5 text-left transition-colors ${
          product === 'crate'
            ? 'border-primary bg-primary/5'
            : 'border-border bg-card hover:border-primary/40'
        }`}
      >
        <div className="aspect-[4/3] w-full rounded-md bg-muted/50 p-1.5">
          <DrawingView2D
            geometry={cratePreview.geometry}
            view="iso"
            selectedIndex={-1}
            mini
            viewBox={{ x: 0, y: 0, width: 1000, height: 560 }}
          />
        </div>
        <p className="mt-2 text-xs font-medium text-foreground">普通木箱 G 型</p>
        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
          内 {DEMO_CRATE_DEFAULTS.innerLengthMm} × {DEMO_CRATE_DEFAULTS.innerWidthMm} ×{' '}
          {DEMO_CRATE_DEFAULTS.innerHeightMm} mm
        </p>
      </button>
    </div>
  );
}
