import { expect, test } from '@playwright/test';

// 公开页（product/落地页.md R-落地页-001 / 002 / 003 / 005 / 006）：
// `/` 为商业化平台首页；02 木包装页为租户落地页（子域根），主域旧路由已下线。
const TENANT_ORIGIN = 'http://sulin.lvh.me:3000';

test('平台首页：主旨、联合运营段落与微信评估入口', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  expect(new URL(page.url()).pathname).toBe('/');
  await expect(
    page.getByRole('heading', { level: 1, name: '让 AI 原型变成能上线的产品' }),
  ).toBeVisible();
  await expect(
    page.getByText('把 VibeCoding 作品重建为在线多人访问且可持续迭代的正式产品。', {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByText('上线期免费')).toHaveCount(0);
  await expect(page.getByText('AI 原型 → 正式产品')).toHaveCount(0);
  await expect(page.getByText('先评估，再决定；不用先付费。')).toHaveCount(0);

  const header = page.locator('header').first();
  await expect(header.getByRole('link', { name: '合拍' })).toBeVisible();
  const mainNav = header.getByRole('navigation', { name: '主导航' });
  for (const name of ['为什么', '怎么做', '实际案例', '合作流程']) {
    await expect(mainNav.getByRole('link', { name, exact: true })).toBeVisible();
  }
  await expect(header.getByRole('link', { name: '免费评估', exact: true })).toBeVisible();
  await expect(header.getByRole('link', { name: '免费注册', exact: true })).toHaveCount(0);
  await expect(header.getByRole('link', { name: '注册企业', exact: true })).toHaveCount(0);

  // 首屏主图：进销存数据看板 SVG + 三张浮动标注
  const homeStage = page.getByTestId('home-stage');
  await expect(homeStage).toBeVisible();
  await expect(homeStage.getByRole('img', { name: '进销存数据看板' })).toBeVisible();
  await expect(homeStage.getByText('多人在线')).toBeVisible();
  await expect(homeStage.getByText('操作留痕', { exact: true })).toBeVisible();
  await expect(homeStage.getByText('自动备份')).toBeVisible();

  for (const point of ['保留你的业务规则', '补齐工程底座', '上线后可持续迭代']) {
    await expect(page.getByText(point, { exact: true })).toBeVisible();
  }

  await expect(page.getByRole('heading', { name: '原型是 demo，不是系统' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '缺的不是功能，是一套工程底座' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '将美好落到地基上' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '实际案例' })).toBeVisible();

  // 案例区：两个真实系统的可交互演示（复用线上组件）
  const caseTabs = page.getByRole('tablist', { name: '实际案例' });
  await expect(caseTabs.getByRole('tab', { name: /icourt/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('heading', { name: 'icourt', exact: true })).toBeVisible();
  await expect(page.getByText('储备选题')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);

  await caseTabs.getByRole('tab', { name: /颂林包装/ }).click();
  await expect(page.getByRole('heading', { name: '颂林包装', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '托盘', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '框架箱', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '3D', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect
    .poll(async () => page.locator('[data-testid="case-demo"] canvas').count())
    .toBeGreaterThan(0);
  await expect(page.getByRole('heading', { name: '先评估，再决定' })).toBeVisible();

  // 联合运营（伙伴模式）独立段落：标题横幅 + 三栏平铺分工 + 文字链接
  await expect(page.getByRole('heading', { name: '联合运营（伙伴模式）' })).toBeVisible();
  await expect(
    page.getByText('如果你希望自己的产品可以对外销售，或分享给更多客户', { exact: false }),
  ).toBeVisible();
  for (const role of ['系统与运维', '客户与经营', '分工与商务']) {
    await expect(page.getByText(role, { exact: true })).toBeVisible();
  }
  await expect(page.getByRole('link', { name: '聊聊联合运营 →' })).toBeVisible();

  // 首页不展示包装方案入口，也不内嵌完整工作台
  await expect(page.getByRole('link', { name: /查看包装方案/ })).toHaveCount(0);
  await expect(page.locator('#workbench')).toHaveCount(0);

  // 微信评估入口
  await expect(page.locator('#contact')).toBeVisible();
  await expect(page.getByText('15036776856')).toBeVisible();
  await expect(page.getByRole('button', { name: '复制微信号' })).toBeVisible();
});

test('平台首页：手机端吸底评估入口与无横向滚动', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: '让 AI 原型变成能上线的产品' }),
  ).toBeVisible();
  await expect(
    page.getByTestId('sticky-cta').getByRole('link', { name: '免费评估我的demo' }),
  ).toBeVisible();
  await expect(page.getByText('免费注册企业')).toHaveCount(0);

  // 痛点模块在手机上改为纵向手风琴：默认展开第一项，点击切换展开项
  const mobileProblem = page.getByTestId('home-problem-mobile');
  await mobileProblem.scrollIntoViewIfNeeded();
  const firstProblem = mobileProblem.getByRole('button', { name: /没有账号，没有权限，改了不留痕/ });
  const secondProblem = mobileProblem.getByRole('button', {
    name: /无法在线访问，多端数据不同步/,
  });
  await expect(firstProblem).toHaveAttribute('aria-expanded', 'true');
  await expect(
    mobileProblem.getByText('原型只有一个 admin 账号，所有人用它登录。', { exact: false }),
  ).toBeVisible();
  await secondProblem.click();
  await expect(secondProblem).toHaveAttribute('aria-expanded', 'true');
  await expect(firstProblem).toHaveAttribute('aria-expanded', 'false');
  await expect(
    mobileProblem.getByText('数据只在这台电脑的浏览器里。换个浏览器', { exact: false }),
  ).toBeVisible();
  await expect(
    mobileProblem.getByText('原型只有一个 admin 账号，所有人用它登录。', { exact: false }),
  ).toHaveCount(0);

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test('02 租户落地页：品牌壳、首屏舞台、在线试算与登录入口', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${TENANT_ORIGIN}/`);
  expect(new URL(page.url()).pathname).toBe('/');
  await expect(page.getByRole('heading', { level: 1, name: /木箱、托盘/ })).toBeVisible();
  await expect(page.getByText('上线期免费 · 注册即用')).toHaveCount(0);
  await expect(page.getByText('免费注册', { exact: true })).toHaveCount(0);

  const header = page.locator('header').first();
  await expect(header.getByRole('navigation', { name: '主导航' })).toHaveCount(0);
  await expect(header.getByRole('link', { name: '返回首页', exact: true })).toHaveCount(0);
  await expect(header.getByRole('link', { name: '登录', exact: true })).toBeVisible();
  await expect(header.getByRole('link', { name: '技术支持：合拍', exact: true })).toBeVisible();

  // 首屏舞台：模板 tab 在舞台下方；首屏不出现统计与说明
  const heroStage = page.getByTestId('hero-stage');
  const heroTemplates = page.getByTestId('hero-templates');
  await expect(heroStage).toBeVisible();
  await expect(heroTemplates).toBeVisible();
  await expect(heroStage.getByText('净体积')).toHaveCount(0);
  await expect(page.getByText(/简化演示，只含结构与尺寸/)).toHaveCount(0);

  await expect
    .poll(
      async () =>
        (await heroStage.locator('canvas').count()) +
        (await heroStage.getByText('当前浏览器不支持 3D', { exact: false }).count()),
    )
    .toBeGreaterThan(0);

  if ((await heroStage.locator('canvas').count()) > 0) {
    await expect(heroStage.getByText(/长 1200 mm/).first()).toBeVisible();
    await expect(heroStage.getByText(/宽 800 mm/).first()).toBeVisible();
    await heroTemplates.getByRole('button', { name: '三纵梁两向进叉', exact: true }).click();
    await expect(heroStage.getByText(/长 1100 mm/).first()).toBeVisible();
    await expect(heroStage.getByText(/宽 1100 mm/).first()).toBeVisible();
  }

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
  await expect(demo.getByText(/登录后可在工作台出图纸与材料清单/)).toBeVisible();
  await demo.getByTestId('preset-notched').click();
  await expect(demo.getByText(/长 1100 mm/).first()).toBeVisible();
  await expect(demo.getByText(/宽 1100 mm/).first()).toBeVisible();

  await demo.getByLabel('宽度', { exact: true }).fill('1000');
  await expect(demo.getByText(/宽 1000 mm/).first()).toBeVisible();
  await expect(demo.getByTestId('demo-metrics')).toContainText('外形尺寸');
  await expect(demo.getByTestId('demo-metrics')).toContainText('净体积');
  await expect(demo.getByTestId('demo-metrics')).toContainText('重量');

  const bom = demo.getByTestId('demo-bom');
  await expect(bom).toContainText('构件清单');
  await expect(bom).not.toHaveAttribute('open', '');
  await bom.locator('summary').click();
  await expect(bom.locator('tbody tr').first()).toBeVisible();

  await expect
    .poll(
      async () =>
        (await demo.locator('canvas').count()) +
        (await demo.getByText('当前浏览器不支持 3D', { exact: false }).count()),
    )
    .toBeGreaterThan(0);

  await demo.getByRole('tab', { name: '木箱' }).click();
  await expect(demo.getByLabel('内长', { exact: true })).toHaveValue('1200');
  await expect(demo.getByLabel('内宽', { exact: true })).toHaveValue('800');
  await expect(demo.getByLabel('内高', { exact: true })).toHaveValue('900');
  await demo.getByLabel('内高', { exact: true }).fill('1000');
  await expect(demo.getByTestId('demo-metrics')).toContainText('构件');

  await demo.getByRole('link', { name: '登录后开始设计' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('02 租户落地页：手机端无吸底 CTA、首屏看 3D、无横向滚动', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${TENANT_ORIGIN}/`);
  await expect(page.getByRole('heading', { level: 1, name: /木箱、托盘/ })).toBeVisible();

  const mobileHeader = page.locator('header').first();
  await expect(mobileHeader.getByRole('navigation', { name: '主导航' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '免费注册企业' })).toHaveCount(0);
  await expect(page.getByTestId('sticky-cta')).toHaveCount(0);

  await expect(page.getByTestId('chain-steps')).toBeHidden();
  await expect(page.getByTestId('chain-panel-04')).toBeVisible();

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

  await page.locator('#workbench-demo').scrollIntoViewIfNeeded();
  await page.locator('#workbench-demo').getByRole('tab', { name: '3D 视图' }).click();
  await expect
    .poll(
      async () =>
        (await page.locator('#workbench-demo canvas').count()) +
        (await page.getByText('当前浏览器不支持 3D', { exact: false }).count()),
    )
    .toBeGreaterThan(0);

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test('02 租户落地页：减弱动效时舞台不自动旋转，内容直接可见', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${TENANT_ORIGIN}/`);

  await expect(page.getByTestId('hero-stage')).toHaveAttribute('data-auto-rotate', 'false');
  await expect(page.getByRole('heading', { level: 1, name: /木箱、托盘/ })).toBeVisible();
  await expect(page.getByTestId('chain-panel-04')).toBeVisible();

  await page.locator('#features').scrollIntoViewIfNeeded();
  await expect(page.getByRole('heading', { name: /已经上线的/ })).toBeVisible();

  await page.locator('#final-cta').scrollIntoViewIfNeeded();
  await expect(page.getByText(/登录后即可开始设计/)).toBeVisible();
});

test('主域旧方案页已下线，注册页重定向登录', async ({ request }) => {
  const oldPage = await request.get('http://localhost:3000/solutions/wood-packaging', {
    maxRedirects: 0,
  });
  expect(oldPage.status()).toBe(404);

  const register = await request.get('http://localhost:3000/register', { maxRedirects: 0 });
  expect([302, 307]).toContain(register.status());
  expect(register.headers()['location']).toContain('/login');
});

test('首页 02 案例提供独立站点入口，01 不提供', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  const siteLink = page.getByRole('link', { name: /查看独立站点/ });
  await expect(siteLink).toHaveCount(0);

  await page.getByRole('tablist', { name: '实际案例' }).getByRole('tab', { name: /颂林包装/ }).click();
  await expect(siteLink).toBeVisible();
  await expect(siteLink).toHaveAttribute('href', 'http://sulin.lvh.me:3000/');
  await expect(siteLink).toHaveAttribute('target', '_blank');
});
