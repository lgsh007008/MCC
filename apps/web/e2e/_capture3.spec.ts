import { expect, test } from '@playwright/test';

test('capture foundation images', async ({ page }) => {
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

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/login');
  await page.getByPlaceholder('请输入 11 位手机号').fill('13800000001');
  await page.getByPlaceholder('请输入密码').fill('Mcc@2026');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/admin\/workbench$/);

  await page.goto('/admin/users');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'e:/MCC/apps/web/public/landing/case-users.png' });

  await page.goto('/admin/audit-logs');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'e:/MCC/apps/web/public/landing/case-audit.png' });
});
