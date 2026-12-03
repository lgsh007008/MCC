import { expect, test } from '@playwright/test';

// 经营工作台（product/workbench.md R-工作台-001 / R-平台布局-005）：
// TN-00001 首页模式为 MODULE/sawmill_workbench：登录直接进入工作台，
// 顶部标签默认取模块显示名「经营工作台」（运营可自定义）；侧栏同路径入口由菜单设置控制显隐，默认显示。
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

test('TN-00001 登录 → 首页工作台 → 区块展示', async ({ page }) => {
  await page.goto('/login');
  await page.getByPlaceholder('请输入 11 位手机号').fill('13800000001');
  await page.getByPlaceholder('请输入密码').fill('Mcc@2026');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/admin\/workbench$/);

  // 首页标签固定最左且不可关闭；标题默认取模块显示名（运营可自定义）；侧栏同路径入口由菜单设置控制显隐（默认显示）
  await expect(
    page.getByRole('tab', { name: '经营工作台', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('link', { name: '经营工作台', exact: true })).toBeVisible();
  await expect(page.getByTestId('workbench-page')).toBeVisible();
  await expect(page.getByRole('heading', { name: '经营工作台' })).toBeVisible();

  for (const title of ['经营概览', '生产批次', '库存概览', '最近销售单', '最近采购单']) {
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
  }
  await expect(page.getByText('总收入', { exact: true })).toBeVisible();
  await expect(page.getByText(/加载失败/)).toHaveCount(0);
  await expect(page.getByText('快捷入口')).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(overflow).toBe(false);
});
