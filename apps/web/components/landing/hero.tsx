'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { PALLET_TEMPLATE_OPTIONS } from '@mcc/shared';
import { cn } from '@/lib/utils';
import { PublicStage } from './public-stage';
import { ProductSwitch } from './product-switch';
import {
  DEMO_CRATE_DEFAULTS,
  DEMO_PRODUCT_LABELS,
  buildDemoCrate,
  buildDemoPallet,
  type DemoProduct,
  type DemoTemplate,
} from '@/lib/landing/demo';

// 首屏（product/落地页.md R-落地页-001 / 004）：
// 左侧只留标题、一句说明与双 CTA；右侧产品窗口舞台，模板在舞台下方以极简文字 tab 切换。
export function LandingHero(): React.ReactElement {
  const [product, setProduct] = React.useState<DemoProduct>('pallet');
  const [template, setTemplate] = React.useState<DemoTemplate>('block');
  const option = PALLET_TEMPLATE_OPTIONS.find((item) => item.value === template);

  const palletDemo = React.useMemo(
    () =>
      buildDemoPallet(
        template,
        option?.defaultLengthMm ?? 1200,
        option?.defaultWidthMm ?? 800,
      ),
    [template, option?.defaultLengthMm, option?.defaultWidthMm],
  );
  const crateDemo = React.useMemo(
    () =>
      buildDemoCrate(
        DEMO_CRATE_DEFAULTS.innerLengthMm,
        DEMO_CRATE_DEFAULTS.innerWidthMm,
        DEMO_CRATE_DEFAULTS.innerHeightMm,
      ),
    [],
  );
  const demo = product === 'pallet' ? palletDemo : crateDemo;
  const productLabel = DEMO_PRODUCT_LABELS[product];

  return (
    <section className="relative bg-background">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 pb-12 pt-8 md:grid-cols-[0.9fr_1.1fr] md:items-center md:gap-14 md:px-8 md:pb-16 md:pt-10">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
            上线期免费 · 注册即用
          </span>

          <h1 className="mt-4 text-3xl font-semibold leading-[1.15] tracking-tight text-foreground md:mt-5 md:text-5xl">
            木箱、托盘，
            <br />
            从图纸到出货。
          </h1>

          <p className="mt-5 max-w-md text-sm leading-7 text-muted-foreground md:text-base md:leading-8">
            设计、料单、订单、生产、出货，一条链路。
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/register"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-primary px-6 text-base font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              免费注册
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              href="#workbench"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-landing-line px-6 text-base text-foreground transition-colors hover:border-primary/40 hover:bg-landing-section"
            >
              进入在线工作台
            </Link>
          </div>
        </div>

        <div className="relative lg:-mr-2 xl:-mr-6">
          <div className="mb-3 flex justify-start">
            <ProductSwitch product={product} onChange={setProduct} />
          </div>

          <PublicStage
            demo={demo}
            productName={productLabel}
            template={template}
            onTemplateChange={setTemplate}
            showTemplates={false}
            showHeader={false}
            showStats={false}
            autoRotate
            emphasis="stage"
            testId="hero-stage"
            stageClassName="aspect-[4/3] md:aspect-[16/11]"
          />

          {product === 'pallet' ? (
            <div data-testid="hero-templates" className="mt-3 flex gap-1 overflow-x-auto">
              {PALLET_TEMPLATE_OPTIONS.map((item) => {
                const active = template === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTemplate(item.value)}
                    className={cn(
                      'shrink-0 border-b-2 px-2.5 py-2 text-landing-nav transition-colors',
                      active
                        ? 'border-primary text-foreground'
                        : 'border-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
