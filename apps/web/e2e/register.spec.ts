import { expect, test } from '@playwright/test';

// 自助注册冒烟（product/账号与权限.md R-账号与权限-005 / design/账号与权限.md §9）：
// 登录页入口 → 注册企业 → 自动登录进入后台 → 退出 → 新手机号 + 密码登录。
// 每次运行创建独立租户（来源自助注册），用于验证即时开通与自动登录。

test('注册企业 → 自动进入后台 → 退出 → 新手机号登录', async ({ page }) => {
  const stamp = Date.now();
  const companyName = `e2e-注册企业-${stamp}`;
  const adminName = `e2e-管理员-${stamp}`;
  const phone = `137${String(stamp).slice(-8)}`;
  const password = 'Secret#12345';

  await page.goto('/login');
  await page.getByRole('link', { name: '注册企业' }).click();
  await expect(page).toHaveURL(/\/register$/);
  // 与登录页共用 AuthShell：右侧只保留自动旋转的托盘舞台
  const registerStage = page.getByTestId('register-stage');
  await expect(registerStage).toBeVisible();
  await expect(registerStage.getByRole('button')).toHaveCount(0);
  await expect(registerStage.getByText('净体积')).toHaveCount(0);
  await expect(page.getByText('注册后，直接开始设计。')).toHaveCount(0);
  await expect(page.getByText('Live demo')).toHaveCount(0);

  await page.getByLabel('企业名称').fill(companyName);
  await page.getByLabel('管理员姓名').fill(adminName);
  await page.getByLabel('手机号').fill(phone);
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByLabel('确认密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '注册并进入' }).click();

  // 注册即开通并自动登录。ADR-017：自助注册只开通标准版套餐（额度），不登记任何业务模块，
  // 进入 /admin 后显示「尚未开通业务模块」空态，由运营随后登记扩展。
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText('尚未开通业务模块')).toBeVisible();
  await expect(page.getByRole('link', { name: '销售单', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '包装设计', exact: true })).toHaveCount(0);

  // 退出后用新手机号 + 密码重新登录
  // 登出是整页跳转；等 load 完成再填表，避免地址已变但新页面尚未 hydrate 时输入被重置
  await page.getByRole('button', { name: '账号菜单' }).click();
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load' }),
    page.getByRole('menuitem', { name: '退出登录' }).click(),
  ]);
  await expect(page).toHaveURL(/\/login$/);

  const phoneInput = page.getByPlaceholder('请输入 11 位手机号');
  const passwordInput = page.getByPlaceholder('请输入密码');
  await phoneInput.fill(phone);
  await expect(phoneInput).toHaveValue(phone);
  await passwordInput.fill(password);
  await expect(passwordInput).toHaveValue(password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText('尚未开通业务模块')).toBeVisible();
});

test('注册选行业包：自动安装并进入首页，包装设计快捷入口可见', async ({ page }) => {
  const stamp = Date.now();
  const companyName = `e2e-行业包-${stamp}`;
  const adminName = `e2e-行业管理员-${stamp}`;
  const phone = `136${String(stamp).slice(-8)}`;
  const password = 'Secret#12345';

  await page.goto('/register');
  await page.getByLabel('企业名称').fill(companyName);
  // 所属行业为可选下拉（design/行业包.md）：选木包装包后注册即安装
  await page.getByLabel('所属行业（可选）').click();
  await page.getByRole('option', { name: '木包装全链路包', exact: true }).click();
  await page.getByLabel('管理员姓名').fill(adminName);
  await page.getByLabel('手机号').fill(phone);
  await page.getByLabel('密码', { exact: true }).fill(password);
  await page.getByLabel('确认密码', { exact: true }).fill(password);
  await page.getByRole('button', { name: '注册并进入' }).click();

  // 新租户未配置默认落地 → 进首页；包装设计作为快捷入口出现，空态不出现
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole('main').getByRole('link', { name: '包装设计', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('tablist', { name: '页面标签' }).getByRole('tab', {
      name: '首页',
      exact: true,
    }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('尚未开通业务模块')).toHaveCount(0);
});

test('注册页：手机表单优先，不展示桌面演示舞台', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/register');

  await expect(page.getByRole('heading', { name: '注册企业', exact: true })).toBeVisible();
  await expect(page.getByLabel('企业名称')).toBeVisible();
  await expect(page.getByLabel('确认密码', { exact: true })).toBeVisible();
  await expect(page.getByTestId('register-stage')).toBeHidden();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});
