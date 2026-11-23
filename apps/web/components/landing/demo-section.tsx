'use client';

import * as React from 'react';
import { PALLET_TEMPLATE_OPTIONS } from '@mcc/shared';
import { TemplateGallery } from './template-gallery';
import { MiniWorkbench } from './mini-workbench';
import { ProductSwitch } from './product-switch';
import {
  DEMO_CRATE_DEFAULTS,
  buildDemoCrate,
  buildDemoPallet,
  type DemoProduct,
  type DemoTemplate,
} from '@/lib/landing/demo';

// 在线工作台区块（product/落地页.md R-落地页-002 / design/落地页.md §7）：
// 托盘与木箱共用同一份演示状态；模板画廊与迷你工作台共享参数，点击卡片会把结构带入工作台。
export function DemoSection(): React.ReactElement {
  const [product, setProduct] = React.useState<DemoProduct>('pallet');
  const [template, setTemplate] = React.useState<DemoTemplate>('block');
  const [lengthMm, setLengthMm] = React.useState(1200);
  const [widthMm, setWidthMm] = React.useState(800);
  const [innerLengthMm, setInnerLengthMm] = React.useState<number>(
    DEMO_CRATE_DEFAULTS.innerLengthMm,
  );
  const [innerWidthMm, setInnerWidthMm] = React.useState<number>(
    DEMO_CRATE_DEFAULTS.innerWidthMm,
  );
  const [innerHeightMm, setInnerHeightMm] = React.useState<number>(
    DEMO_CRATE_DEFAULTS.innerHeightMm,
  );

  const demo = React.useMemo(
    () =>
      product === 'pallet'
        ? buildDemoPallet(template, lengthMm, widthMm)
        : buildDemoCrate(innerLengthMm, innerWidthMm, innerHeightMm),
    [product, template, lengthMm, widthMm, innerLengthMm, innerWidthMm, innerHeightMm],
  );

  const scrollToWorkbench = React.useCallback((): void => {
    window.requestAnimationFrame(() => {
      document.getElementById('workbench-demo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const chooseTemplate = React.useCallback((value: DemoTemplate): void => {
    setProduct('pallet');
    setTemplate(value);
    const option = PALLET_TEMPLATE_OPTIONS.find((item) => item.value === value);
    if (option) {
      setLengthMm(option.defaultLengthMm);
      setWidthMm(option.defaultWidthMm);
    }
  }, []);

  const chooseFromGallery = (value: DemoTemplate): void => {
    chooseTemplate(value);
    scrollToWorkbench();
  };

  const chooseCrate = (): void => {
    setProduct('crate');
    scrollToWorkbench();
  };

  return (
    <section
      id="workbench"
      className="scroll-mt-20 border-b border-border bg-background"
    >
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-[0.18em] text-primary uppercase">
              Online workbench
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-foreground md:text-4xl">
              不只是看图，直接改参数。
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              选托盘结构或木箱箱型，再拖尺寸。二维、三维、结果数字与构件清单会一起变；打开全屏，就是一块可玩的工作台。
            </p>
          </div>
          <p className="font-mono text-[11px] tracking-wide text-muted-foreground">
            产品 → 尺寸 → 3D → 清单
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <ProductSwitch product={product} onChange={setProduct} />
          <p className="text-[11px] text-muted-foreground">托盘与木箱共用同一套设计链路</p>
        </div>

        <TemplateGallery
          product={product}
          selected={template}
          onSelect={chooseFromGallery}
          onSelectCrate={chooseCrate}
        />

        <div id="workbench-demo" className="scroll-mt-24">
          <MiniWorkbench
            product={product}
            template={template}
            lengthMm={lengthMm}
            widthMm={widthMm}
            innerLengthMm={innerLengthMm}
            innerWidthMm={innerWidthMm}
            innerHeightMm={innerHeightMm}
            demo={demo}
            onProductChange={setProduct}
            onTemplateChange={chooseTemplate}
            onLengthChange={setLengthMm}
            onWidthChange={setWidthMm}
            onInnerLengthChange={setInnerLengthMm}
            onInnerWidthChange={setInnerWidthMm}
            onInnerHeightChange={setInnerHeightMm}
          />
        </div>
      </div>
    </section>
  );
}
