'use client';

import * as React from 'react';
import { DEMO_PRODUCT_LABELS, type DemoProduct } from '@/lib/landing/demo';

// 托盘 / 木箱切换（product/落地页.md R-落地页-002）：
// 首屏与在线工作台共用，切换后几何、构件清单与尺寸参数同步换源。
export function ProductSwitch({
  product,
  onChange,
  className,
}: {
  product: DemoProduct;
  onChange: (value: DemoProduct) => void;
  className?: string;
}): React.ReactElement {
  return (
    <div
      role="tablist"
      aria-label="产品类型"
      className={`inline-flex rounded-full border border-border bg-card p-0.5 ${className ?? ''}`}
    >
      {(['pallet', 'crate'] as const).map((item) => (
        <button
          key={item}
          type="button"
          role="tab"
          aria-selected={product === item}
          onClick={() => onChange(item)}
          className={`inline-flex h-11 items-center rounded-full px-4 text-xs transition-colors md:h-8 md:px-3 ${
            product === item
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {DEMO_PRODUCT_LABELS[item]}
        </button>
      ))}
    </div>
  );
}
