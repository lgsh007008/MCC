import { expect, test } from '@playwright/test';

// 多标签页（product/平台布局.md「多标签页」；design/平台布局.md §1.6）：
// 首页标签是语义槽位（R-平台布局-005）：TN-00001 首页为工作台，标签默认取模块显示名，打开页面生成标签、
// 同路径去重、关闭当前跳左邻、刷新会话内保留、退出登录清空。

async function login(page: import('@playwright/test').Page): Promise<void> {
  await page.goto('/login');
  await page.getByPlaceholder('请输入 11 位手机号').fill('13800000001');
  await page.getByPlaceholder('请输入密码').fill('Mcc@2026');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/admin\/workbench$/);
}

// 隐藏 Next 开发工具的悬浮层，避免它遮挡侧栏底部控件（仅 dev 存在）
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

test('多标签页：生成 / 切换 / 关闭 / 刷新保留 / 登出清空', async ({ page }) => {
  await login(page);

  const tablist = page.getByRole('tablist', { name: '页面标签' });
  await expect(tablist.getByRole('tab', { name: '经营工作台', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('link', { name: '经营工作台', exact: true })).toBeVisible();
  // 未溢出时不出现左右切换按钮
  await expect(page.getByRole('button', { name: '左移标签' })).toHaveCount(0);

  // 打开包装设计 → 新增标签并激活（首页标签保持最左）
  await page.getByRole('link', { name: '包装设计', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/packaging-design$/);
  await expect(tablist.getByRole('tab', { name: '包装设计', exact: true })).toHaveAttribute('aria-selected', 'true');

  // 打开销售单列表 → 新增标签并激活
  await page.getByRole('link', { name: '销售单', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/sale-orders$/);
  await expect(tablist.getByRole('tab', { name: '销售单', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(tablist.getByRole('tab')).toHaveCount(3);

  // 重复进入同一路径只激活，不新增
  await page.getByRole('tab', { name: '包装设计', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/packaging-design$/);
  await page.getByRole('tab', { name: '销售单', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/sale-orders$/);
  await expect(tablist.getByRole('tab')).toHaveCount(3);

  // 新建页生成独立标签（标题 = 菜单名 + 页面标识）
  await page.getByRole('link', { name: '新建', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/sale-orders\/new$/);
  await expect(
    tablist.getByRole('tab', { name: '销售单 / 新建', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(tablist.getByRole('tab')).toHaveCount(4);

  // 切回列表标签
  await tablist.getByRole('tab', { name: '销售单', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/sale-orders$/);

  // 关闭当前标签（销售单）→ 跳右邻（新建）
  await page.getByRole('button', { name: '关闭 销售单', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/sale-orders\/new$/);
  await expect(tablist.getByRole('tab')).toHaveCount(3);

  // 关闭最右标签（销售单 / 新建）→ 跳左邻（包装设计）
  await page.getByRole('button', { name: '关闭 销售单 / 新建', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/packaging-design$/);
  await expect(tablist.getByRole('tab')).toHaveCount(2);

  // 刷新后标签在会话内保留
  await page.getByRole('link', { name: '销售单', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/sale-orders$/);
  await page.reload();
  await expect(tablist.getByRole('tab')).toHaveCount(3);
  await expect(tablist.getByRole('tab', { name: '销售单', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // 多标签 + 窄视口：溢出只能发生在标签栏内部，不得出现页面级横向滚动
  await page.goto('/admin/customers');
  await expect(tablist.getByRole('tab')).toHaveCount(4);
  await page.goto('/admin/customers/new');
  await expect(tablist.getByRole('tab')).toHaveCount(5);
  await page.goto('/admin/sale-orders/new');
  await expect(tablist.getByRole('tab')).toHaveCount(6);
  await page.setViewportSize({ width: 420, height: 900 });
  await expect.poll(() => tablist.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  // 溢出时出现左右切换按钮：左侧到边界禁用，点击右移后标签栏自身滚动
  const leftArrow = page.getByRole('button', { name: '左移标签' });
  const rightArrow = page.getByRole('button', { name: '右移标签' });
  await expect(leftArrow).toBeVisible();
  await expect(leftArrow).toBeDisabled();
  await expect(rightArrow).toBeEnabled();
  await rightArrow.click();
  await expect.poll(() => tablist.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  await expect(leftArrow).toBeEnabled();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth <= document.documentElement.clientWidth &&
          document.body.scrollWidth <= document.body.clientWidth,
      ),
    )
    .toBe(true);

  // 退出登录后标签存储被清空
  await page.getByRole('button', { name: '账号菜单' }).click();
  await page.getByText('退出登录', { exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => window.sessionStorage.getItem('mcc.tabs.v1'))).toBeNull();
});

test('多标签页：单标签刷新只重取当前页数据，不丢筛选与标签', async ({ page }) => {
  await login(page);
  const tablist = page.getByRole('tablist', { name: '页面标签' });

  await page.getByRole('link', { name: '客户档案', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/customers$/);
  const nameFilter = page.getByPlaceholder('客户名称');
  await nameFilter.fill('未保存筛选');
  const tabCount = await tablist.getByRole('tab').count();

  // 当前标签刷新：只重取当前页数据，筛选与标签状态保留
  const listRequest = page.waitForRequest(
    (req) => req.method() === 'GET' && new URL(req.url()).pathname === '/api/v1/customers',
  );
  await page.getByRole('button', { name: '刷新 客户档案', exact: true }).click();
  await listRequest;
  await expect(nameFilter).toHaveValue('未保存筛选');
  await expect(tablist.getByRole('tab')).toHaveCount(tabCount);
  await expect(page).toHaveURL(/\/admin\/customers$/);
  await expect(
    tablist.getByRole('tab', { name: '客户档案', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');

  // 非当前标签刷新：先切换到该标签
  await page.getByRole('link', { name: '销售单', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/sale-orders$/);
  const customerTab = tablist.getByRole('tab', { name: '客户档案', exact: true });
  await customerTab.hover();
  await page.getByRole('button', { name: '刷新 客户档案', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/customers$/);
  await expect(customerTab).toHaveAttribute('aria-selected', 'true');
});
