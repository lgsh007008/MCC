import type { Metadata } from 'next';
import { LandingHeader } from '@/components/landing/landing-header';
import { LandingHero } from '@/components/landing/hero';
import { ChainStory } from '@/components/landing/chain-story';
import { ProductScope, WhyDesign } from '@/components/landing/product-scope';
import { DemoSection } from '@/components/landing/demo-section';
import { FeatureGrid } from '@/components/landing/feature-grid';
import { FinalCta } from '@/components/landing/final-cta';
import { SiteFooter } from '@/components/landing/site-footer';
import { StickyCta } from '@/components/landing/sticky-cta';

// 木包装行业方案页（product/落地页.md R-落地页-001 / design/落地页.md）：
// 单页、无需登录；承载全链路叙事、在线试算与 3D 演示，从平台首页导航进入。
export const metadata: Metadata = {
  title: '万木客｜木包装行业方案',
  description:
    '上线期免费：木箱、托盘的方案、图纸与料单在线生成，从包装设计贯通订单、生产与出货。',
  openGraph: {
    title: '万木客｜木包装行业方案',
    description:
      '上线期免费：木箱、托盘的方案、图纸与料单在线生成，从包装设计贯通订单、生产与出货。',
    type: 'website',
  },
};

export default function WoodPackagingSolutionPage(): React.ReactElement {
  return (
    <div data-landing className="min-h-screen bg-background pb-20 text-foreground md:pb-0">
      <LandingHeader />
      <main>
        <LandingHero />
        <ChainStory />
        <ProductScope />
        <WhyDesign />
        <DemoSection />
        <FeatureGrid />
        <FinalCta />
      </main>
      <SiteFooter />
      <StickyCta />
    </div>
  );
}
