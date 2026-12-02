import type { Metadata } from 'next';
import { HomeCapabilities } from '@/components/landing/home-capabilities';
import { HomeFinalCta } from '@/components/landing/home-final-cta';
import { HomeHero } from '@/components/landing/home-hero';
import { HomePlatform } from '@/components/landing/home-platform';
import { HomeSolution } from '@/components/landing/home-solution';
import { LandingHeader } from '@/components/landing/landing-header';
import { SiteFooter } from '@/components/landing/site-footer';
import { StickyCta } from '@/components/landing/sticky-cta';

// 商业化平台首页（product/落地页.md R-005 / design/落地页.md）：
// 公开单页，面向多行业企业；复用落地页暖白表面与行业页的编辑式结构，
// 但不搬木色 3D、包装内容或在线试算器。
export const metadata: Metadata = {
  title: '合拍｜一个平台，装下每家企业自己的流程',
  description:
    '共用一套内核，业务按需开通；每家企业独立空间、独立流程，互不干扰。上线期免费，包装行业方案已上线。',
  openGraph: {
    title: '合拍｜一个平台，装下每家企业自己的流程',
    description:
      '共用一套内核，业务按需开通；每家企业独立空间、独立流程，互不干扰。上线期免费。',
    type: 'website',
  },
};

export default function HomePage(): React.ReactElement {
  return (
    <div data-landing className="min-h-screen bg-background text-foreground">
      <LandingHeader mode="home" />
      <main>
        <HomeHero />
        <HomePlatform />
        <HomeCapabilities />
        <HomeSolution />
        <HomeFinalCta />
      </main>
      <SiteFooter />
      <StickyCta />
    </div>
  );
}
