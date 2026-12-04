import { expect, test } from '@playwright/test';

// 注册入口已下线（product/账号与权限.md R-005）：/register 重定向登录，登录页不再显示「注册企业」。
test('注册页重定向登录，登录页不显示注册入口', async ({ page }) => {
  await page.goto('/register');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('link', { name: '注册企业', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '返回首页', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '技术支持：合拍', exact: true })).toBeVisible();
});
