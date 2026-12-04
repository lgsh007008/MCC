import { extractTenantSubdomain } from '@mcc/shared';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { TenantLandingShell } from '@/components/landing/tenant-landing-shell';
import { TENANT_LANDING_COMPONENTS } from '@/lib/landing/tenant-landing-components';
import { getTenantLanding } from '@/lib/landing/tenant-landings';
import {
  resolveTenantBrandingByHost,
  tenantBrandingMetadata,
} from '@/lib/tenant-branding-server';

// 租户落地页（product/落地页.md R-006 / design/落地页.md §1.1）：
// proxy 命中注册表时把子域根重写到这里；主域直接访问由 proxy 拦截，这里再兜底 404。
export async function generateMetadata(): Promise<Metadata> {
  const branding = await resolveTenantBrandingByHost();
  return tenantBrandingMetadata(
    branding,
    branding?.browserTitle?.trim() || branding?.displayName?.trim() || '企业空间',
  );
}

export default async function TenantLandingPage(): Promise<React.ReactElement> {
  const headerStore = await headers();
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host') ?? '';
  const subdomain = extractTenantSubdomain(host, process.env.TENANT_BASE_DOMAIN);
  const landing = getTenantLanding(subdomain);
  if (!landing) {
    notFound();
  }

  const branding = await resolveTenantBrandingByHost();
  const Landing = TENANT_LANDING_COMPONENTS[landing.key];

  return (
    <TenantLandingShell brand={branding}>
      <Landing />
    </TenantLandingShell>
  );
}
