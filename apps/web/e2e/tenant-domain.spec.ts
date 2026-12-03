import { expect, test } from '@playwright/test';

// 租户子域根路径（product/租户.md R-租户-006、design/租户.md §6.7）：
// 主站根保持商业化首页；子域根 302 到登录页并带 no-store；子域页 noindex；
// 子域内已登录用户从根进入后按视口进 /admin；未知子域落统一中性提示。
// 依赖：迁移回填 TN-00001 的子域前缀 meihao；web / server 均以 TENANT_BASE_DOMAIN=lvh.me 启动。
const TENANT_ORIGIN = 'http://meihao.lvh.me:3000';
const UNKNOWN_ORIGIN = 'http://unknown-tenant.lvh.me:3000';

test('主站根保持首页，且不带子域 noindex 头', async ({ request }) => {
  const response = await request.get('http://localhost:3000/');
  expect(response.status()).toBe(200);
  expect(response.headers()['x-robots-tag']).toBeUndefined();
});

test('子域根 302 到登录页，重定向不可缓存', async ({ request }) => {
  const response = await request.get(`${TENANT_ORIGIN}/`, { maxRedirects: 0 });
  expect(response.status()).toBe(302);
  expect(response.headers()['location']).toContain('/login?from=tenant-root');
  expect(response.headers()['cache-control']).toBe('no-store');
});

test('子域页面带 noindex，且不进入共享缓存', async ({ request }) => {
  const response = await request.get(`${TENANT_ORIGIN}/login`);
  expect(response.status()).toBe(200);
  expect(response.headers()['x-robots-tag']).toContain('noindex');
  expect(response.headers()['cache-control']).toBe('no-store');
});

test('子域登录页与后台标题、favicon 跟随租户品牌', async ({ page, request }) => {
  const brandingResponse = await request.get(`${TENANT_ORIGIN}/api/v1/public/tenant-branding`);
  expect(brandingResponse.ok()).toBeTruthy();
  const branding = (await brandingResponse.json()) as {
    displayName: string;
    browserTitle?: string;
    logoUrl?: string | null;
  };
  const expectedTitle = (branding.browserTitle || branding.displayName).trim();

  await page.goto(`${TENANT_ORIGIN}/login`);
  await expect.poll(() => page.title()).toBe(expectedTitle);
  if (branding.logoUrl) {
    await expect(page.locator('link#tenant-favicon')).toHaveAttribute('href', branding.logoUrl);
  } else {
    await expect(page.locator('link#tenant-favicon')).toHaveCount(0);
  }
});

test('子域加入页无 token 展示租户品牌壳，隐藏表单并提示邀请链接', async ({ page, request }) => {
  const brandingResponse = await request.get(`${TENANT_ORIGIN}/api/v1/public/tenant-branding`);
  expect(brandingResponse.ok()).toBeTruthy();
  const branding = (await brandingResponse.json()) as { displayName: string };

  await page.goto(`${TENANT_ORIGIN}/join`);
  await expect(page.getByText('请使用管理员发送的邀请链接。')).toBeVisible();
  await expect(page.getByText(branding.displayName).first()).toBeVisible();
  await expect(page.getByPlaceholder('请输入姓名')).toHaveCount(0);
});

test('子域加入页 token 无效时仍展示租户品牌壳', async ({ page }) => {
  await page.goto(`${TENANT_ORIGIN}/join?token=invalid-invite-token-1234567890`);
  await expect(
    page.getByText('邀请链接无效或已过期，请使用管理员发送的新链接。'),
  ).toBeVisible();
  await expect(page.getByPlaceholder('请输入姓名')).toHaveCount(0);
});

test('子域内登录后，从根进入按视口进 /admin', async ({ page, request }) => {
  const brandingResponse = await request.get(`${TENANT_ORIGIN}/api/v1/public/tenant-branding`);
  expect(brandingResponse.ok()).toBeTruthy();
  const branding = (await brandingResponse.json()) as {
    displayName: string;
    browserTitle?: string;
  };
  const expectedTitle = (branding.browserTitle || branding.displayName).trim();

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${TENANT_ORIGIN}/login`);
  await page.getByPlaceholder('请输入 11 位手机号').fill('13800000001');
  await page.getByPlaceholder('请输入密码').fill('Mcc@2026');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/admin/);
  await expect.poll(() => page.title()).toBe(expectedTitle);

  // 子域根 → 302 /login?from=tenant-root → 登录页静默 refresh → /admin → 按首页模式进工作台
  await page.goto(`${TENANT_ORIGIN}/`);
  await expect(page).toHaveURL(/\/admin\/workbench$/);
});

test('未知子域根落登录页统一中性提示', async ({ page }) => {
  await page.goto(`${UNKNOWN_ORIGIN}/`);
  // 302 到 /login?from=tenant-root；静默判定失败后清掉参数并显示中性提示
  await expect(page).toHaveURL(/\/login(\?from=tenant-root)?$/);
  await expect(page.getByText('该企业不存在或已停用，请联系平台运营。')).toBeVisible();
});
