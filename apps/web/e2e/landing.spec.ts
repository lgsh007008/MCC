import { expect, test } from '@playwright/test';

// 公开页（product/落地页.md R-落地页-001 / 002 / 003 / 005）：
// `/` 为商业化平台首页；`/solutions/wood-packaging` 为行业方案页，承载舞台与在线试算。

test('平台首页：定位、平台结构、行业入口与导航', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  expect(new URL(page.url()).pathname).toBe('/');
  await expect(
    page.getByRole('heading', { level: 1, name: '一个平台，装下每家企业自己的流程' }),
  ).toBeVisible();
  await expect(page.getByText('上线期免费 · 注册即用')).toBeVisible();

  const header = page.locator('header').first();
  await expect(header.getByRole('link', { name: '合拍' })).toBeVisible();
  const mainNav = header.getByRole('navigation', { name: '主导航' });
  for (const name of ['平台', '能力', '行业方案', '开通方式']) {
    await expect(mainNav.getByRole('link', { name, exact: true })).toBeVisible();
  }

  // 首屏产品窗口舞台：通用业务界面三态 tab，切换后内容与选中态同步
  const homeStage = page.getByTestId('home-stage');
  await expect(homeStage).toBeVisible();
  await expect(homeStage.getByRole('tab', { name: '订单' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await homeStage.getByRole('tab', { name: '财务' }).click();
  await expect(homeStage.getByRole('tab', { name: '财务' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(homeStage.getByText('资金与往来')).toBeVisible();
  await expect(page.getByText('托盘')).toHaveCount(0);
  await expect(page.getByText('木箱')).toHaveCount(0);

  // 业务链路四段：接单 / 排产 / 交付 / 对账
  await expect(page.getByRole('heading', { name: '从接单到对账，一套系统走完' })).toBeVisible();
  for (const step of ['接单', '排产', '交付', '对账']) {
    await expect(page.getByRole('heading', { name: step, exact: true }).first()).toBeVisible();
  }

  // 暖白表面 + 分层结构 + 能力网格 + 行业方案分栏 + 结尾 CTA
  await expect(page.getByRole('heading', { name: '一个平台，适配不同行业' })).toBeVisible();
  await expect(page.getByText('平台内核', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: '能力按需组合' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '行业方案' })).toBeVisible();
  await expect(page.locator('#final-cta')).toBeVisible();

  // 首页不放行业演示：无在线试算锚点、无 3D canvas
  await expect(page.locator('#workbench')).toHaveCount(0);
  await expect(page.locator('canvas')).toHaveCount(0);

  // 行业方案入口可达
  await page.getByRole('link', { name: /查看木包装方案/ }).click();
  await expect(page).toHaveURL(/\/solutions\/wood-packaging$/);
});

test('平台首页：手机端吸底注册条与无横向滚动', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: '一个平台，装下每家企业自己的流程' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: '免费注册企业' })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test('行业方案页：首屏舞台 → 在线试算 → 调参 → 注册入口', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/solutions/wood-packaging');
  expect(new URL(page.url()).pathname).toBe('/solutions/wood-packaging');
  await expect(page.getByRole('heading', { level: 1, name: /木箱、托盘/ })).toBeVisible();
  await expect(page.getByText('上线期免费 · 注册即用')).toBeVisible();

  // 悬浮胶囊导航：顶部与滚动后状态切换，四个锚点与登录 / 注册常驻
  const header = page.locator('header').first();
  await expect(header).toHaveAttribute('data-scrolled', 'false');
  const mainNav = header.getByRole('navigation', { name: '主导航' });
  for (const name of ['全链路', '产品', '在线体验', '能力']) {
    await expect(mainNav.getByRole('link', { name, exact: true })).toBeVisible();
  }
  await expect(header.getByRole('link', { name: '返回首页', exact: true })).toBeVisible();
  await expect(header.getByRole('link', { name: '登录', exact: true })).toBeVisible();
  await expect(header.getByRole('link', { name: '免费注册', exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect(header).toHaveAttribute('data-scrolled', 'true');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(header).toHaveAttribute('data-scrolled', 'false');

  // 首屏舞台：模板 tab 在舞台下方；首屏不出现统计与说明
  const heroStage = page.getByTestId('hero-stage');
  const heroTemplates = page.getByTestId('hero-templates');
  await expect(heroStage).toBeVisible();
  await expect(heroTemplates).toBeVisible();
  await expect(heroStage.getByText('净体积')).toHaveCount(0);
  await expect(page.getByText(/简化演示，只含结构与尺寸/)).toHaveCount(0);

  // 桌面首屏进入视口后加载 3D；WebGL 不可用时回退文案
  await expect
    .poll(
      async () =>
        (await heroStage.locator('canvas').count()) +
        (await heroStage.getByText('当前浏览器不支持 3D', { exact: false }).count()),
    )
    .toBeGreaterThan(0);

  // 尺寸标注随模板 tab 切换（仅 3D 视图可见）
  if ((await heroStage.locator('canvas').count()) > 0) {
    await expect(heroStage.getByText(/长 1200 mm/).first()).toBeVisible();
    await expect(heroStage.getByText(/宽 800 mm/).first()).toBeVisible();
    await heroTemplates.getByRole('button', { name: '三纵梁两向进叉', exact: true }).click();
    await expect(heroStage.getByText(/长 1100 mm/).first()).toBeVisible();
    await expect(heroStage.getByText(/宽 1100 mm/).first()).toBeVisible();
  }

  // 首屏舞台是视觉主体：强调态 + 页面级无横向滚动
  await expect(heroStage).toHaveAttribute('data-emphasis', 'stage');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);

  // 全链路滚动叙事：滚到第 03 块，左侧第 03 步高亮
  await page
    .getByTestId('chain-panel-03')
    .evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await expect
    .poll(async () => page.getByTestId('chain-step-03').getAttribute('data-active'))
    .toBe('true');

  // 在线试算器：结构预设 → 数字输入 → 指标 → 折叠清单
  await page.locator('#workbench').scrollIntoViewIfNeeded();
  const demo = page.locator('#workbench-demo');
  await expect(demo.getByText(/上线期免费/)).toBeVisible();
  await demo.getByTestId('preset-notched').click();
  await expect(demo.getByText(/长 1100 mm/).first()).toBeVisible();
  await expect(demo.getByText(/宽 1100 mm/).first()).toBeVisible();

  // 直接改数字参数：舞台尺寸与四项指标同步
  await demo.getByLabel('宽度', { exact: true }).fill('1000');
  await expect(demo.getByText(/宽 1000 mm/).first()).toBeVisible();
  await expect(demo.getByTestId('demo-metrics')).toContainText('外形尺寸');
  await expect(demo.getByTestId('demo-metrics')).toContainText('净体积');
  await expect(demo.getByTestId('demo-metrics')).toContainText('重量');

  // 构件清单默认折叠，展开后同源输出
  const bom = demo.getByTestId('demo-bom');
  await expect(bom).toContainText('构件清单');
  await expect(bom).not.toHaveAttribute('open', '');
  await bom.locator('summary').click();
  await expect(bom.locator('tbody tr').first()).toBeVisible();

  // 在线试算器 3D：加载 canvas 或回退
  await expect
    .poll(
      async () =>
        (await demo.locator('canvas').count()) +
        (await demo.getByText('当前浏览器不支持 3D', { exact: false }).count()),
    )
    .toBeGreaterThan(0);

  // 木箱演示：切到木箱后，内尺寸与清单同步
  await demo.getByRole('tab', { name: '木箱' }).click();
  await expect(demo.getByLabel('内长', { exact: true })).toHaveValue('1200');
  await expect(demo.getByLabel('内宽', { exact: true })).toHaveValue('800');
  await expect(demo.getByLabel('内高', { exact: true })).toHaveValue('900');
  await demo.getByLabel('内高', { exact: true }).fill('1000');
  await expect(demo.getByTestId('demo-metrics')).toContainText('构件');

  // 按当前尺寸进入注册
  await demo.getByRole('link', { name: '按此尺寸开始设计' }).click();
  await expect(page).toHaveURL(/\/register$/);
});

test('行业方案页：手机端底部 CTA、首屏看 3D、在线试算器与无横向滚动', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/solutions/wood-packaging');
  await expect(page.getByRole('heading', { level: 1, name: /木箱、托盘/ })).toBeVisible();

  // 移动端导航保持现状：隐藏锚点，不出现菜单入口
  const mobileHeader = page.locator('header').first();
  await expect(mobileHeader.getByRole('navigation', { name: '主导航' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /菜单/ })).toHaveCount(0);

  // 全链路在手机上退化为纵向堆叠：步骤导航隐藏，四块面板可见
  await expect(page.getByTestId('chain-steps')).toBeHidden();
  await expect(page.getByTestId('chain-panel-04')).toBeVisible();

  // 手机端固定注册条
  await expect(page.getByRole('link', { name: '免费注册企业' })).toBeVisible();

  // 首屏舞台：先出静态轴测，点击「看 3D」再加载
  const heroStage = page.getByTestId('hero-stage');
  await heroStage.scrollIntoViewIfNeeded();
  await heroStage.getByRole('button', { name: '看 3D' }).click();
  await expect
    .poll(
      async () =>
        (await heroStage.locator('canvas').count()) +
        (await heroStage.getByText('当前浏览器不支持 3D', { exact: false }).count()),
    )
    .toBeGreaterThan(0);

  // 在线试算器：手机点击 3D 视图再加载
  await page.locator('#workbench-demo').scrollIntoViewIfNeeded();
  await page.locator('#workbench-demo').getByRole('tab', { name: '3D 视图' }).click();
  await expect
    .poll(
      async () =>
        (await page.locator('#workbench-demo canvas').count()) +
        (await page.getByText('当前浏览器不支持 3D', { exact: false }).count()),
    )
    .toBeGreaterThan(0);

  // 页面级无横向滚动
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test('行业方案页：减弱动效时舞台不自动旋转，内容直接可见', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/solutions/wood-packaging');

  await expect(page.getByTestId('hero-stage')).toHaveAttribute('data-auto-rotate', 'false');
  await expect(page.getByRole('heading', { level: 1, name: /木箱、托盘/ })).toBeVisible();
  await expect(page.getByTestId('chain-panel-04')).toBeVisible();

  await page.locator('#features').scrollIntoViewIfNeeded();
  await expect(page.getByRole('heading', { name: /已经上线的/ })).toBeVisible();

  await page.locator('#final-cta').scrollIntoViewIfNeeded();
  await expect(page.getByText(/上线期免费，设计、出图、料单不收费/)).toBeVisible();
});
