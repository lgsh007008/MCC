import { expect, test, type Page } from '@playwright/test';

// 品牌只读完整预览（product/租户.md R-租户-006 / design/租户.md §7）：
// 编辑页底部「预览」写本地草稿并在新标签页打开；覆盖登录 / 加入 / 后台 / 移动 / 域名与令牌；
// 预览不保存、不调用写接口。账号：seed 初始化 opsadmin / Mcc@2026。

const BRANDING_PATH = '/ops/tenants/default/branding';
const PREVIEW_PATH = `${BRANDING_PATH}/preview`;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const inject = (): void => {
      const style = document.createElement('style');
      style.textContent = 'nextjs-portal{display:none!important}';
      document.head.appendChild(style);
    };
    if (document.head) {
      inject();
    } else {
      document.addEventListener('DOMContentLoaded', inject);
    }
  });
});

async function loginOps(page: Page): Promise<void> {
  await page.goto('/ops/login');
  await page.getByPlaceholder('请输入平台账号').fill('opsadmin');
  await page.getByPlaceholder('请输入密码').fill('Mcc@2026');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/ops\/tenants$/);
}

test('品牌预览：未保存草稿在新标签页按场景只读展示', async ({ page, context }) => {
  await loginOps(page);

  // 草稿只在客户端，不落库：改标题 + 换海蓝，不点保存
  await page.goto(BRANDING_PATH);
  await expect(page.getByLabel('登录标题')).toBeVisible();
  const previewTitle = `预览标题-${Date.now()}`;
  await page.getByLabel('登录标题').fill(previewTitle);
  await page.getByRole('button', { name: '海蓝', exact: true }).click();
  await expect(page.getByRole('button', { name: '海蓝', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  const [previewPage] = await Promise.all([
    context.waitForEvent('page'),
    page.getByRole('button', { name: '预览', exact: true }).click(),
  ]);
  await previewPage.waitForLoadState('domcontentloaded');

  await expect(previewPage).toHaveURL(new RegExp(`${PREVIEW_PATH}$`));
  await expect(previewPage.getByText('未保存草稿', { exact: false })).toBeVisible();
  await expect(previewPage.getByTestId('branding-preview-login')).toBeVisible();
  await expect(previewPage.getByRole('heading', { name: previewTitle })).toBeVisible();
  await expect(previewPage.locator('div[data-tenant-theme="ocean"]')).toBeVisible();

  // 移动端切换
  await previewPage.getByRole('button', { name: '移动', exact: true }).click();
  await expect(previewPage.getByTestId('branding-preview-login-mobile')).toBeVisible();
  await previewPage.getByRole('button', { name: 'PC', exact: true }).click();
  await expect(previewPage.getByTestId('branding-preview-login')).toBeVisible();

  // 加入页
  await previewPage.getByRole('tab', { name: '加入页' }).click();
  await expect(previewPage.getByTestId('branding-preview-join')).toBeVisible();

  // 后台壳 / 移动壳
  await previewPage.getByRole('tab', { name: '后台壳' }).click();
  await expect(previewPage.getByTestId('branding-preview-admin')).toBeVisible();
  await previewPage.getByRole('tab', { name: '移动壳' }).click();
  await expect(previewPage.getByTestId('branding-preview-mobile')).toBeVisible();

  // 域名与令牌：7 个品牌令牌 + 域名区
  await previewPage.getByRole('tab', { name: '域名与令牌' }).click();
  await expect(previewPage.getByTestId('branding-preview-domain')).toBeVisible();
  await expect(previewPage.getByTestId('branding-token-list').locator('[data-token-row]')).toHaveCount(7);

  // 清理本地草稿，避免影响后续用例
  await previewPage.evaluate(() => {
    Object.keys(window.localStorage)
      .filter((key) => key.startsWith('mcc:branding-preview:'))
      .forEach((key) => window.localStorage.removeItem(key));
  });
});

test('品牌预览：无草稿时提示回到编辑页', async ({ page }) => {
  await loginOps(page);
  await page.goto(PREVIEW_PATH);
  await page.evaluate(() => window.localStorage.removeItem('mcc:branding-preview:default'));

  await page.goto(PREVIEW_PATH);
  await expect(page.getByText('没有可预览的草稿')).toBeVisible();
  await page.getByRole('link', { name: '返回编辑' }).click();
  await expect(page).toHaveURL(new RegExp(`${BRANDING_PATH}$`));
});
