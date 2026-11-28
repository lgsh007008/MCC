'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { PALLET_DEFAULT_MATERIALS, PALLET_TEMPLATE_OPTIONS } from '@mcc/shared';
import { DrawingView2D } from '@/components/packaging/drawing-view-2d';
import { PublicStage } from './public-stage';
import { ProductSwitch } from './product-switch';
import { landingCard } from './surfaces';
import {
  DEMO_CRATE_DEFAULTS,
  DEMO_INNER_HEIGHT_RANGE,
  DEMO_LENGTH_RANGE,
  DEMO_PRODUCT_LABELS,
  DEMO_WIDTH_RANGE,
  buildDemoCrate,
  buildDemoPallet,
  formatDemoNumber,
  type DemoModel,
  type DemoProduct,
  type DemoTemplate,
} from '@/lib/landing/demo';

interface Range {
  min: number;
  max: number;
  step: number;
}

type DimensionKey = 'length' | 'width' | 'innerLength' | 'innerWidth' | 'innerHeight';

const CRATE_TEMPLATE_LABEL = '普通木箱 G 型';
const PREVIEW_VIEW_BOX = { x: 0, y: 0, width: 1000, height: 560 };

function materialName(code: string): string {
  return PALLET_DEFAULT_MATERIALS.find((item) => item.code === code)?.name ?? code;
}

function DimensionField({
  label,
  value,
  range,
  onChange,
}: {
  label: string;
  value: number;
  range: Range;
  onChange: (value: number) => void;
}): React.ReactElement {
  const id = React.useId();

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-foreground">
          {label}
        </label>
        <div className="flex items-center gap-1">
          <input
            id={id}
            type="number"
            inputMode="numeric"
            min={range.min}
            max={range.max}
            step={range.step}
            value={value}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (Number.isFinite(next)) {
                onChange(Math.min(range.max, Math.max(range.min, next)));
              }
            }}
            className="h-8 w-20 rounded-md border border-landing-line bg-background px-2 text-right font-mono text-xs tabular-nums text-foreground outline-none focus:border-primary"
          />
          <span className="text-landing-sub text-muted-foreground">mm</span>
        </div>
      </div>
      <input
        type="range"
        aria-label={`${label}滑杆`}
        min={range.min}
        max={range.max}
        step={range.step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 h-9 w-full accent-primary"
      />
    </div>
  );
}

function PresetCard({
  label,
  demo,
  active,
  testId,
  onClick,
}: {
  label: string;
  demo: DemoModel;
  active: boolean;
  testId: string;
  onClick?: () => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={active}
      onClick={onClick}
      className={`min-w-0 rounded-landing-card border p-2 text-left transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-landing-card-hover motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${
        active
          ? 'border-primary bg-primary/5 shadow-landing-card-hover'
          : 'border-landing-line bg-landing-card shadow-landing-card'
      }`}
    >
      <div className="aspect-[4/3] w-full rounded-md bg-landing-section p-1">
        <DrawingView2D
          geometry={demo.geometry}
          view="iso"
          selectedIndex={-1}
          mini
          decorative
          viewBox={PREVIEW_VIEW_BOX}
        />
      </div>
      <p className="mt-1.5 text-landing-sub leading-4 font-medium break-words text-foreground">
        {label}
      </p>
    </button>
  );
}

function BomDetails({ demo }: { demo: DemoModel }): React.ReactElement {
  return (
    <details
      data-testid="demo-bom"
      className="group mt-4 overflow-hidden rounded-landing-card border border-landing-line bg-background"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs [&::-webkit-details-marker]:hidden">
        <span className="font-medium text-foreground">构件清单</span>
        <span className="flex items-center gap-2 font-mono tabular-nums text-muted-foreground">
          {demo.components.length} 种 · {demo.geometry.pieces.length} 件 ·{' '}
          {formatDemoNumber(demo.bom.netVolumeM3, 3)} m³
          <ChevronDown
            className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </span>
      </summary>
      <div className="max-h-64 overflow-auto border-t border-landing-line">
        <table className="w-full min-w-[560px] text-left text-xs">
          <thead className="sticky top-0 bg-muted text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">构件</th>
              <th className="px-4 py-2 font-medium">规格 mm</th>
              <th className="px-4 py-2 font-medium">数量</th>
              <th className="px-4 py-2 font-medium">材料</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-landing-line">
            {demo.components.map((item, index) => (
              <tr key={`${item.name}-${item.role}-${index}`}>
                <td className="px-4 py-2">{item.name}</td>
                <td className="px-4 py-2 font-mono tabular-nums text-muted-foreground">
                  {item.lengthMm}×{item.widthMm}×{item.heightMm}
                </td>
                <td className="px-4 py-2 font-mono tabular-nums">{item.quantity}</td>
                <td className="px-4 py-2 text-muted-foreground">
                  {materialName(item.materialCode)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// 在线试算器（product/落地页.md R-落地页-002 / design/落地页.md §7）：
// 单区块、参数优先：产品与结构预设在上，托盘调长宽、木箱调内尺寸，右侧舞台与下方指标实时联动。
export function DemoSection(): React.ReactElement {
  const [product, setProduct] = React.useState<DemoProduct>('pallet');
  const [template, setTemplate] = React.useState<DemoTemplate>('block');
  const [dimensions, setDimensions] = React.useState<Record<DimensionKey, number>>({
    length: 1200,
    width: 800,
    innerLength: DEMO_CRATE_DEFAULTS.innerLengthMm,
    innerWidth: DEMO_CRATE_DEFAULTS.innerWidthMm,
    innerHeight: DEMO_CRATE_DEFAULTS.innerHeightMm,
  });

  const demo = React.useMemo(
    () =>
      product === 'pallet'
        ? buildDemoPallet(template, dimensions.length, dimensions.width)
        : buildDemoCrate(dimensions.innerLength, dimensions.innerWidth, dimensions.innerHeight),
    [product, template, dimensions],
  );

  const palletPreviews = React.useMemo(
    () =>
      PALLET_TEMPLATE_OPTIONS.map((option) => ({
        option,
        demo: buildDemoPallet(option.value, option.defaultLengthMm, option.defaultWidthMm),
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

  const chooseTemplate = (value: DemoTemplate): void => {
    setProduct('pallet');
    setTemplate(value);
    const option = PALLET_TEMPLATE_OPTIONS.find((item) => item.value === value);
    if (option) {
      setDimensions((current) => ({
        ...current,
        length: option.defaultLengthMm,
        width: option.defaultWidthMm,
      }));
    }
  };

  const updateDimension = (key: DimensionKey, value: number): void => {
    setDimensions((current) => ({ ...current, [key]: value }));
  };

  const productLabel = DEMO_PRODUCT_LABELS[product];

  return (
    <section id="workbench" className="scroll-mt-20 bg-background">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <div className="max-w-2xl">
          <p className="text-xs font-medium tracking-[0.18em] text-primary uppercase">
            Online configurator
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-foreground md:text-4xl">
            改尺寸，马上看到包装与用料。
          </h2>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">
            选结构、调长宽，2D / 3D、尺寸与用料同步变化。
          </p>
        </div>

        <div
          id="workbench-demo"
          className="mt-8 scroll-mt-24 rounded-landing-card border border-landing-line bg-landing-surface p-4 shadow-landing-card md:p-5"
        >
          <div className="border-b border-landing-line pb-4">
            <ProductSwitch product={product} onChange={setProduct} />
          </div>

          <div className="mt-4 grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
            <div className="space-y-4 lg:row-span-2">
              <div>
                <p className="text-xs font-medium text-foreground">结构预设</p>
                {product === 'pallet' ? (
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {palletPreviews.map(({ option, demo: preview }) => (
                      <PresetCard
                        key={option.value}
                        label={option.label}
                        demo={preview}
                        active={template === option.value}
                        testId={`preset-${option.value}`}
                        onClick={() => chooseTemplate(option.value)}
                      />
                    ))}
                  </div>
                ) : (
                  <div className={`mt-2 flex items-center gap-3 p-2.5 ${landingCard}`}>
                    <div className="w-20 shrink-0 rounded-md bg-landing-section p-1">
                      <DrawingView2D
                        geometry={cratePreview.geometry}
                        view="iso"
                        selectedIndex={-1}
                        mini
                        decorative
                        viewBox={PREVIEW_VIEW_BOX}
                      />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-foreground">{CRATE_TEMPLATE_LABEL}</p>
                      <p className="mt-0.5 text-landing-sub text-muted-foreground">
                        固定结构 · 可调内尺寸
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-landing-card border border-landing-line bg-background p-4">
                <p className="text-xs font-medium text-foreground">尺寸参数</p>
                <div className="mt-3 space-y-3">
                  {product === 'pallet' ? (
                    <>
                      <DimensionField
                        label="长度"
                        value={dimensions.length}
                        range={DEMO_LENGTH_RANGE}
                        onChange={(value) => updateDimension('length', value)}
                      />
                      <DimensionField
                        label="宽度"
                        value={dimensions.width}
                        range={DEMO_WIDTH_RANGE}
                        onChange={(value) => updateDimension('width', value)}
                      />
                    </>
                  ) : (
                    <>
                      <DimensionField
                        label="内长"
                        value={dimensions.innerLength}
                        range={DEMO_LENGTH_RANGE}
                        onChange={(value) => updateDimension('innerLength', value)}
                      />
                      <DimensionField
                        label="内宽"
                        value={dimensions.innerWidth}
                        range={DEMO_WIDTH_RANGE}
                        onChange={(value) => updateDimension('innerWidth', value)}
                      />
                      <DimensionField
                        label="内高"
                        value={dimensions.innerHeight}
                        range={DEMO_INNER_HEIGHT_RANGE}
                        onChange={(value) => updateDimension('innerHeight', value)}
                      />
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="min-w-0">
              <PublicStage
                demo={demo}
                productName={productLabel}
                showViewToggle
                showStats={false}
                autoRotate
                label={`${productLabel}试算`}
                testId="workbench-stage"
                className="min-w-0"
                stageClassName="aspect-[4/3] lg:aspect-[16/10]"
              />
            </div>

            <div className="min-w-0">
              <div data-testid="demo-metrics" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-landing-card border border-landing-line bg-background p-3">
                  <p className="text-landing-sub text-muted-foreground">外形尺寸</p>
                  <p className="mt-1 font-mono text-landing-sub tabular-nums text-foreground">
                    {demo.geometry.L} × {demo.geometry.W} × {demo.geometry.H}{' '}
                    <span className="text-muted-foreground">mm</span>
                  </p>
                </div>
                <div className="rounded-landing-card border border-landing-line bg-background p-3">
                  <p className="text-landing-sub text-muted-foreground">净体积</p>
                  <p className="mt-1 font-mono text-landing-sub tabular-nums text-foreground">
                    {formatDemoNumber(demo.bom.netVolumeM3, 3)} m³
                  </p>
                </div>
                <div className="rounded-landing-card border border-landing-line bg-background p-3">
                  <p className="text-landing-sub text-muted-foreground">重量</p>
                  <p className="mt-1 font-mono text-landing-sub tabular-nums text-foreground">
                    {formatDemoNumber(demo.bom.weightKg, 1)} kg
                  </p>
                </div>
                <div className="rounded-landing-card border border-landing-line bg-background p-3">
                  <p className="text-landing-sub text-muted-foreground">构件</p>
                  <p className="mt-1 font-mono text-landing-sub tabular-nums text-foreground">
                    {demo.geometry.pieces.length} 件
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-landing-sub leading-5 text-muted-foreground">
                  简化演示：不保存、不导出；上线期免费，注册后可出图纸与材料清单。
                </p>
                <Link
                  href="/register"
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
                >
                  按此尺寸开始设计
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          <BomDetails demo={demo} />
        </div>
      </div>
    </section>
  );
}
