import type { Metadata } from 'next';
import { HomeCases } from '@/components/landing/home-cases';
import { HomeFinalCta } from '@/components/landing/home-final-cta';
import { HomeFoundation } from '@/components/landing/home-foundation';
import { HomeHero } from '@/components/landing/home-hero';
import { HomeMethod } from '@/components/landing/home-method';
import { HomePartner } from '@/components/landing/home-partner';
import { HomeProblem } from '@/components/landing/home-problem';
import { HomeProcess } from '@/components/landing/home-process';
import { LandingHeader } from '@/components/landing/landing-header';
import { SiteFooter } from '@/components/landing/site-footer';
import { StickyCta } from '@/components/landing/sticky-cta';

// AI 原型产品化服务首页（product/落地页.md R-005 / design/落地页.md）：
// 公开单页，严格按 `.商业推广/主旨.md` 的叙事顺序：主张 → 问题 → 解法 → 结果 → 案例 → 流程。
export const metadata: Metadata = {
  title: '合拍｜让 AI 原型变成能上线的产品',
  description:
    '把 VibeCoding 作品重建为在线多人访问且可持续迭代的正式产品。保留业务规则，补齐账号权限、审计、数据与部署底座。先评估，再决定。',
  openGraph: {
    title: '合拍｜让 AI 原型变成能上线的产品',
    description:
      '把 VibeCoding 作品重建为在线多人访问且可持续迭代的正式产品。保留业务规则，补齐工程底座。先评估，再决定。',
    type: 'website',
  },
};

export default function HomePage(): React.ReactElement {
  return (
    <div data-landing className="min-h-screen bg-background text-foreground">
      <LandingHeader />
      <main>
        <HomeHero />
        <HomeProblem />
        <HomeFoundation />
        <HomeMethod />
        <HomeCases />
        <HomeProcess />
        <HomePartner />
        <HomeFinalCta />
      </main>
      <SiteFooter />
      <StickyCta targetId="contact" />
    </div>
  );
}
