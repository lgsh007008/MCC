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

// 公开落地页（product/落地页.md R-落地页-001 / design/落地页.md）：
// 单页、无需登录；桌面与手机共用同一响应式页面，不套任何应用壳。
export const metadata: Metadata = {
  title: '万木客｜木箱、托盘，从图纸到出货',
  description:
    '万木客 · 包装全链路平台。上线期免费，以包装设计为起点，木箱、托盘的方案、图纸与料单在线生成；订单、生产、出货全链路逐步接入。',
  openGraph: {
    title: '万木客｜木箱、托盘，从图纸到出货',
    description:
      '上线期免费，以包装设计为起点：木箱、托盘的方案、图纸与料单在线生成；订单、生产、出货全链路逐步接入。',
    type: 'website',
  },
};

export default function LandingPage(): React.ReactElement {
  return (
    <div
      data-landing
      className="min-h-screen bg-background pb-20 text-foreground md:pb-0"
    >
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
