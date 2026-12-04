import { LandingHero } from '@/components/landing/hero';
import { ChainStory } from '@/components/landing/chain-story';
import { ProductScope, WhyDesign } from '@/components/landing/product-scope';
import { DemoSection } from '@/components/landing/demo-section';
import { FeatureGrid } from '@/components/landing/feature-grid';
import { FinalCta } from '@/components/landing/final-cta';

// 02 租户落地页内容（product/落地页.md R-001 / R-002）：
// 公开只读，沿用木包装产品叙事与 3D 演示；页面框架由 TenantLandingShell 提供。
export function WoodPackagingTenantLanding(): React.ReactElement {
  return (
    <>
      <LandingHero />
      <ChainStory />
      <ProductScope />
      <WhyDesign />
      <DemoSection />
      <FeatureGrid />
      <FinalCta />
    </>
  );
}
