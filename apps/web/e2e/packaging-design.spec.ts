import { execSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

// 包装设计（product/包装设计.md R-包装设计-006 / design/包装设计.md §9）：
// 方案库 → 新建工作台 → 单元目录 → 顶栏内联方案名 → 首次保存 → 导出 → 打印报告。
// 工作台结构：平台侧栏自动折叠、顶栏只有打印 / 保存 / 导出、
// 左栏类型小节 + 单列模板行、画布内右侧工具卡；工作台 1:1 单单元。

const projectName = `e2e包装-${Date.now()}`;
const crateName = `e2e包装木箱-${Date.now()}`;

test.describe.configure({ timeout: 120_000 });
test.use({ viewport: { width: 1280, height: 800 } });

// 管理员密码可通过 E2E_ADMIN_PASSWORD 覆盖，避免把本机改过的密码写进仓库。
const ADMIN_PHONE = process.env.E2E_ADMIN_PHONE ?? '13800000001';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'Mcc@2026';

const login = async (page: import('@playwright/test').Page): Promise<void> => {
  await page.goto('/login');
  await page.getByPlaceholder('请输入 11 位手机号').fill(ADMIN_PHONE);
  await page.getByPlaceholder('请输入密码').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: '登录' }).click();
  // TN-00001 首页为工作台（R-平台布局-005）；本用例从首页进入包装设计
  await expect(page).toHaveURL(/\/admin\/workbench$/);
  await page.goto('/admin/packaging-design');
  await expect(page).toHaveURL(/\/admin\/packaging-design$/);
};

const expect3DOrFallback = async (page: import('@playwright/test').Page): Promise<void> => {
  await expect
    .poll(async () => {
      const canvas = await page.locator('canvas').count();
      const fallback = await page.getByText('当前浏览器不支持 WebGL，已回退到轴测图。').count();
      return canvas + fallback;
    })
    .toBeGreaterThan(0);
};

const sidebarState = async (
  page: import('@playwright/test').Page,
): Promise<import('@playwright/test').Locator> => page.locator('[data-slot="sidebar"]').first();

const runPackagingDbScript = (script: string): void => {
  const envFile = join(__dirname, '../../server/.env');
  const databaseUrl =
    process.env.DATABASE_URL ??
    (existsSync(envFile)
      ? /^DATABASE_URL=(.+)$/m.exec(readFileSync(envFile, 'utf8'))?.[1]?.trim()
      : undefined);
  if (!databaseUrl) {
    throw new Error('DATABASE_URL 未配置，无法清理包装测试数据');
  }
  // 脚本落盘再执行：-e 走命令行时，bash 会把反引号当命令替换、把 ${} 当变量展开，Linux CI 上必挂。
  // 落盘放在 server 目录下，才能按该包的 node_modules 解析 @mcc/db。
  const file = join(__dirname, '../../server', `.e2e-db-script-${Date.now()}-${Math.random().toString(16).slice(2)}.mts`);
  writeFileSync(file, script, 'utf8');
  try {
    execSync(`pnpm --filter @mcc/server exec tsx "${file}"`, {
      cwd: join(__dirname, '../..'),
      env: { ...process.env, DATABASE_URL: databaseUrl },
      stdio: 'pipe',
    });
  } finally {
    rmSync(file, { force: true });
  }
};

// 软删除会保留行；e2e 结束后硬删除测试方案，级联清理单元与构件。
test.afterAll(() => {
  runPackagingDbScript(
    "import { PrismaClient } from '@mcc/db'; const p = new PrismaClient(); " +
      'p.packagingProject.deleteMany({ where: { OR: [' +
      "{ name: { startsWith: 'e2e包装-' } }, " +
      "{ name: { startsWith: 'e2e包装木箱-' } }, " +
      "{ name: { startsWith: 'e2e木箱-' } }, " +
      "{ name: { startsWith: 'e2e托盘-' } }] } })" +
      '.then((r) => { console.log(`deleted ${r.count} e2e packaging projects`); return p.$disconnect(); })' +
      '.catch((e) => { console.error(e); process.exit(1); });',
  );
});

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

test('包装设计：单元目录、顶栏内联方案名、单单元保存、只读与打印报告', async ({ page }) => {
  await login(page);

  const refresh = await page.request.post('/api/v1/auth/refresh', { data: {} });
  const { accessToken } = (await refresh.json()) as { accessToken: string };
  const auth = { Authorization: `Bearer ${accessToken}` };
  let projectId = '';

  try {
    await page.goto('/admin/packaging-design');
    await expect(page.getByText('关键字', { exact: true })).toBeVisible();

    // 方案库页面平台侧栏保持平台自身状态（不因工作台路由特例）
    const sidebar = await sidebarState(page);
    await page.getByRole('link', { name: '新建包装方案', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/packaging-design\/new$/);
    await expect(page.getByTestId('packaging-workbench')).toBeVisible();

    // 进入工作台时平台侧栏自动折叠为图标栏，且可手动展开
    await expect(sidebar).toHaveAttribute('data-state', 'collapsed');
    await page.getByRole('button', { name: '展开侧边栏' }).click();
    await expect(sidebar).toHaveAttribute('data-state', 'expanded');

    // 新建欢迎态：无左右栏 / 视图栏 / 工具条，八类结构卡可点；未选结构前保存禁用
    await expect(page.getByText('可用包装结构')).toBeVisible();
    await expect(page.getByRole('button', { name: '保存', exact: true })).toBeDisabled();
    await expect(page.getByRole('complementary', { name: '单元面板' })).toHaveCount(0);
    await expect(page.getByRole('complementary', { name: '工具条' })).toHaveCount(0);
    await expect(page.getByTestId('packaging-viewbar')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /开始设计：/ })).toHaveCount(8);
    await expect(page.locator('[data-welcome-ready="true"]')).toBeVisible();
    await page.getByRole('button', { name: /开始设计：托盘/ }).click();
    const unitPanel = page.getByRole('complementary', { name: '单元面板' });
    await expect(unitPanel).toBeVisible();
    await expect(page.getByTestId('packaging-viewbar')).toBeVisible();
    await expect(page.getByRole('button', { name: '保存', exact: true })).toBeEnabled();
    // 选模板后右栏自动打开参数页；先收起，保证画布信息条完整展示
    await page
      .getByRole('complementary', { name: '工具面板' })
      .getByRole('button', { name: '收起右栏' })
      .click();

    // 顶栏：无返回 / 方案号 / 视图切换；方案名为内联输入；动作顺序为 打印 / 保存 / 导出
    const topbar = page.getByTestId('packaging-workbench').locator('header').first();
    await expect(topbar.getByRole('link', { name: '返回方案库' })).toHaveCount(0);
    await expect(topbar.getByText('PD-新方案')).toHaveCount(0);
    await expect(topbar.getByRole('button', { name: '2D', exact: true })).toHaveCount(0);
    const nameInput = topbar.getByLabel('方案名称');
    await expect(nameInput).toHaveValue('未命名方案');
    for (const name of ['打印', '保存', '导出']) {
      await expect(topbar.getByRole('button', { name, exact: true })).toBeVisible();
    }
    const printBox = await topbar.getByRole('button', { name: '打印', exact: true }).boundingBox();
    const saveBox = await topbar.getByRole('button', { name: '保存', exact: true }).boundingBox();
    const exportBox = await topbar.getByRole('button', { name: '导出', exact: true }).boundingBox();
    expect(printBox!.x).toBeLessThan(saveBox!.x);
    expect(saveBox!.x).toBeLessThan(exportBox!.x);

    // 未保存：打印禁用，导出可用且含 10 个导出项
    await expect(topbar.getByRole('button', { name: '打印', exact: true })).toBeDisabled();
    await topbar.getByRole('button', { name: '导出' }).click();
    const exportMenu = page.getByRole('menu');
    await expect(exportMenu.getByRole('menuitem')).toHaveCount(11);
    for (const name of [
      'SVG 俯视图',
      'SVG 主视图',
      'SVG 侧视图',
      'SVG 轴测图',
      'SVG 整图',
      'DXF 图纸',
      'BOM CSV',
      '开料 CSV',
      '开料 DXF',
      'OBJ 模型',
      'STL 模型',
    ]) {
      await expect(exportMenu.getByRole('menuitem', { name })).toBeVisible();
    }
    await expect(exportMenu.getByRole('menuitem', { name: '撤销' })).toHaveCount(0);
    const svgViewPromise = page.waitForEvent('download');
    await exportMenu.getByRole('menuitem', { name: 'SVG 俯视图' }).click();
    const svgViewDownload = await svgViewPromise;
    expect(svgViewDownload.suggestedFilename()).toMatch(/-俯视图\.svg$/);
    await page.keyboard.press('Escape');

    // 视图栏在画布内：模式 + 2D 方向 + 尺寸信息 / 缩放
    const viewbar = page.getByTestId('packaging-viewbar');
    await expect(viewbar.getByRole('button', { name: '2D', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    for (const name of ['三视图', '俯视', '主视', '侧视', '轴测']) {
      await expect(viewbar.getByRole('button', { name, exact: true })).toBeVisible();
    }
    await expect(page.getByText(/叉孔净高/)).toBeVisible();

    await viewbar.getByRole('button', { name: '俯视', exact: true }).click();
    await expect(viewbar.getByRole('button', { name: '俯视', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // 2D / 3D 共用同一画布框，切换视图不改变框尺寸
    const frame = page.getByTestId('viewport-frame');
    const frame2d = (await frame.boundingBox())!;
    await viewbar.getByRole('button', { name: '3D', exact: true }).click();
    await expect3DOrFallback(page);
    // 3D 爆炸滑杆：默认 0，可调到 60%；切到 2D 隐藏
    await expect(viewbar.getByLabel('爆炸程度')).toHaveValue('0');
    await viewbar.getByLabel('爆炸程度').fill('60');
    await expect(viewbar.getByText('60%')).toBeVisible();
    // 材料图例在 3D / 2D 显示，图纸隐藏
    await expect(page.getByTestId('material-legend')).toBeVisible();
    // 2D / 3D 缩放控件统一：都有 − / + / 复位，且不再出现「复位视角」
    await expect(viewbar.getByRole('button', { name: '放大' })).toBeVisible();
    await expect(viewbar.getByRole('button', { name: '缩小' })).toBeVisible();
    await expect(viewbar.getByRole('button', { name: '复位视图' })).toBeVisible();
    await expect(viewbar.getByRole('button', { name: '复位视角' })).toHaveCount(0);
    await viewbar.getByRole('button', { name: '放大' }).click();
    const frame3d = (await frame.boundingBox())!;
    expect(frame3d.width).toBeCloseTo(frame2d.width, 1);
    expect(frame3d.height).toBeCloseTo(frame2d.height, 1);
    await viewbar.getByRole('button', { name: '2D', exact: true }).click();
    await expect(page.locator('svg[aria-label="包装工程图"]')).toBeVisible();
    await expect(viewbar.getByLabel('爆炸程度')).toHaveCount(0);

    // 首次选中后左栏保持收起；展开目录继续验证
    await expect(
      unitPanel.getByRole('button', { name: '展开目录，选择结构类型' }),
    ).toBeVisible();
    await unitPanel.getByRole('button', { name: '展开目录，选择结构类型' }).click();
    await expect(unitPanel.getByRole('button', { name: '收起左栏' })).toBeVisible();

    // 左栏：类型小节 + 单列模板行（左缩略图、右文字），无增删 / 复制 / 排序
    await expect(unitPanel.getByText('结构目录', { exact: true })).toBeVisible();
    await expect(unitPanel.getByText('托盘', { exact: true })).toBeVisible();
    await expect(unitPanel.getByText('普通木箱', { exact: true })).toBeVisible();
    await expect(unitPanel.getByText('滑木箱', { exact: true })).toBeVisible();
    await expect(unitPanel.getByText('框架箱', { exact: true })).toBeVisible();
    await expect(unitPanel.getByText('围板', { exact: true })).toBeVisible();
    await expect(unitPanel.getByText('垫木', { exact: true })).toBeVisible();
    await expect(unitPanel.getByText('钢带箱', { exact: true })).toBeVisible();
    await expect(unitPanel.getByText('ExPak 箱', { exact: true })).toBeVisible();
    // 19 行模板项（托盘 9 + 其余 6 类各 1 + ExPak 4），每行都带轴测缩略图；类型小节不可折叠
    await expect(unitPanel.locator('button[aria-pressed]')).toHaveCount(19);
    await expect(unitPanel.locator('button[aria-pressed] svg[aria-label="包装工程图"]')).toHaveCount(
      19,
    );
    await expect(unitPanel.locator('[aria-expanded]')).toHaveCount(0);
    await expect(unitPanel.getByRole('button', { name: '添加托盘' })).toHaveCount(0);
    await expect(unitPanel.getByRole('button', { name: '添加木箱' })).toHaveCount(0);
    await expect(unitPanel.getByRole('button', { name: '复制单元' })).toHaveCount(0);
    await expect(unitPanel.getByRole('button', { name: '删除单元' })).toHaveCount(0);
    const palletItem = unitPanel.getByRole('button', {
      name: '托盘 · 九墩块四向进叉',
    });
    await expect(palletItem).toHaveAttribute('aria-pressed', 'true');

    // 左栏边缘把手：收起后 48px 竖条整条可点展开
    await unitPanel.getByRole('button', { name: '收起左栏' }).click();
    await expect(
      unitPanel.getByRole('button', { name: '展开目录，选择结构类型' }),
    ).toBeVisible();
    await expect(unitPanel.getByText('选择结构', { exact: true })).toBeVisible();
    await unitPanel.getByRole('button', { name: '展开目录，选择结构类型' }).click();
    await expect(unitPanel.getByRole('button', { name: '收起左栏' })).toBeVisible();

    // 目录选择木箱 → 右栏自动切到参数；再选回托盘
    const toolPanel = page.getByRole('complementary', { name: '工具面板' });
    await unitPanel.getByRole('button', { name: '普通木箱 · 普通木箱 G 型' }).click();
    await expect(toolPanel.getByLabel('内长（mm）')).toBeVisible();
    await expect(toolPanel.getByText('普通木箱 G 型').first()).toBeVisible();
    await unitPanel.getByRole('button', { name: '托盘 · 九墩块四向进叉' }).click();
    await expect(toolPanel.getByLabel('上铺板模式')).toContainText('自动');
    await expect(toolPanel.getByLabel('下铺板模式')).toContainText('自动');
    await toolPanel.getByLabel('长度（mm）').fill('1300');
    await expect(toolPanel.getByText(/1300 × 800 × \d+ mm/)).toBeVisible();

    // 顶栏方案名内联编辑；右栏收起后点击方案名不自动打开
    await toolPanel.getByRole('button', { name: '收起右栏' }).click();
    await nameInput.fill(projectName);
    await expect(nameInput).toHaveValue(projectName);
    await expect(page.getByRole('complementary', { name: '工具面板' })).toHaveCount(0);

    // 首次保存：弹窗默认名称取顶栏值，只填方案名称与客户
    await page.getByRole('button', { name: '保存', exact: true }).click();
    const saveDialog = page.getByRole('dialog');
    await expect(saveDialog.getByRole('heading', { name: '保存方案' })).toBeVisible();
    await expect(saveDialog.getByLabel('方案名称')).toHaveValue(projectName);
    await saveDialog.getByLabel('客户名称').fill('E2E 客户');
    await saveDialog.getByRole('button', { name: '保存并进入工作台' }).click();
    await expect(page).toHaveURL(/\/admin\/packaging-design\/[0-9a-f-]{36}$/);
    projectId = page.url().split('/').pop() ?? '';
    await expect(page.getByText('已保存', { exact: true })).toBeVisible();
    await expect(sidebar).toHaveAttribute('data-state', 'expanded');

    // 保存只提交当前单元：服务端只有 1 个单元
    const detail = await page.request.get(`/api/v1/packaging/projects/${projectId}`, {
      headers: auth,
    });
    expect(detail.ok()).toBe(true);
    const saved = (await detail.json()) as {
      name: string;
      units: Array<{ unitType: string }>;
    };
    expect(saved.name).toBe(projectName);
    expect(saved.units).toHaveLength(1);
    expect(saved.units[0]!.unitType).toBe('PALLET');

    // 首次保存后类型固定：跨类型目录项禁用，同类型模板仍可换（需确认）
    await expect(unitPanel.getByText('结构目录', { exact: true })).toBeVisible();
    await expect(
      unitPanel.getByRole('button', { name: '普通木箱 · 普通木箱 G 型' }),
    ).toBeDisabled();
    await expect(unitPanel.getByRole('button', { name: '托盘 · 三纵梁两向进叉' })).toBeEnabled();
    await unitPanel.getByRole('button', { name: '托盘 · 三纵梁两向进叉' }).click();
    const changeTemplateDialog = page.getByRole('alertdialog');
    await expect(
      changeTemplateDialog.getByText('更换模板会按新模板重新生成构件，手动修改过的构件将丢失。'),
    ).toBeVisible();
    await changeTemplateDialog.getByRole('button', { name: '更换' }).click();
    await expect(toolPanel.getByLabel('结构模板')).toContainText('三纵梁两向进叉');

    // 右栏「方案」页不再有方案名称，只保留客户 / 范围 / 备注 / 当前单元合计
    await toolPanel.getByRole('tab', { name: '方案', exact: true }).click();
    await expect(toolPanel).toBeVisible();
    await expect(toolPanel.getByLabel('方案名称')).toHaveCount(0);
    await expect(toolPanel.getByLabel('客户名称')).toHaveValue('E2E 客户');
    await expect(toolPanel.getByLabel('使用范围')).toBeVisible();
    await expect(toolPanel.getByLabel('备注')).toBeVisible();
    await toolPanel.getByRole('button', { name: '收起右栏' }).click();

    // 已保存方案的打印报告
    await page.getByRole('button', { name: '打印', exact: true }).click();
    await expect(page).toHaveURL(/\/report$/);
    await expect(page.getByRole('heading', { name: '包装方案结构图与木材料单' })).toBeVisible();
    await expect(page.getByText(/结论：优良/)).toBeVisible();
    await expect(page.getByRole('heading', { name: '木材料单', exact: true })).toBeVisible();
    await expect(page.getByText(/筛查级结果，不代表承载合格/).first()).toBeVisible();

    // 方案库卡片：缩略图 + 客户；列表页不再有卡片 / 列表切换
    await page.goto('/admin/packaging-design');
    const card = page.locator('article').filter({ hasText: projectName });
    await expect(card).toBeVisible();
    await expect(card.getByText('E2E 客户')).toBeVisible();
    await expect(card.locator('svg[aria-label="包装工程图"]')).toBeVisible();
    await expect(card.getByText('进入设计')).toBeVisible();
    await expect(card.getByRole('button', { name: '复制' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: '卡片' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '列表' })).toHaveCount(0);
    // 列表末尾常驻新建卡片，入口与顶部按钮同时可见
    await expect(page.getByRole('link', { name: '新建包装方案（列表末尾）' })).toBeVisible();
  } finally {
    if (projectId) {
      await page.request.delete(`/api/v1/packaging/projects/${projectId}`, {
        headers: auth,
      });
    } else {
      const list = await page.request.get('/api/v1/packaging/projects', {
        headers: auth,
        params: { keyword: projectName, page: 1, pageSize: 10 },
      });
      if (list.ok()) {
        const data = (await list.json()) as { items: Array<{ id: string }> };
        for (const item of data.items) {
          await page.request.delete(`/api/v1/packaging/projects/${item.id}`, {
            headers: auth,
          });
        }
      }
    }
  }
});

test('包装设计：目录切木箱、单单元保存、导出、复制与打印', async ({ page }) => {
  await login(page);

  const refresh = await page.request.post('/api/v1/auth/refresh', { data: {} });
  const { accessToken } = (await refresh.json()) as { accessToken: string };
  const auth = { Authorization: `Bearer ${accessToken}` };
  let projectId = '';
  let duplicateId = '';

  try {
    await page.goto('/admin/packaging-design/new');
    await expect(page.getByTestId('packaging-workbench')).toBeVisible();
    await expect(page.getByText('可用包装结构')).toBeVisible();
    await expect(page.getByRole('button', { name: '保存', exact: true })).toBeDisabled();

    await expect(page.locator('[data-welcome-ready="true"]')).toBeVisible();
    await page.getByRole('button', { name: /开始设计：普通木箱/ }).click();
    const unitPanel = page.getByRole('complementary', { name: '单元面板' });
    const toolPanel = page.getByRole('complementary', { name: '工具面板' });
    await expect(unitPanel).toBeVisible();
    await expect(page.getByRole('button', { name: '保存', exact: true })).toBeEnabled();
    // 首次选中后左栏保持收起；展开后切换模板
    await expect(unitPanel.getByRole('button', { name: '展开目录，选择结构类型' })).toBeVisible();
    await unitPanel.getByRole('button', { name: '展开目录，选择结构类型' }).click();
    await expect(unitPanel.getByText('结构目录', { exact: true })).toBeVisible();

    // 目录切换木箱 → 右栏参数联动外尺寸
    await unitPanel.getByRole('button', { name: '普通木箱 · 普通木箱 G 型' }).click();
    await expect(toolPanel.getByLabel('内长（mm）')).toBeVisible();
    await expect(toolPanel.getByText('普通木箱 G 型').first()).toBeVisible();
    await toolPanel.getByLabel('内长（mm）').fill('1000');
    await expect(toolPanel.getByText('1210 × 1010 × 1020 mm')).toBeVisible();

    await page.getByRole('button', { name: '保存', exact: true }).click();
    const saveDialog = page.getByRole('dialog');
    await saveDialog.getByLabel('方案名称').fill(crateName);
    await saveDialog.getByRole('button', { name: '保存并进入工作台' }).click();
    await expect(page).toHaveURL(/\/admin\/packaging-design\/[0-9a-f-]{36}$/);
    projectId = page.url().split('/').pop() ?? '';

    // 单单元保存：服务端只有 1 个 CRATE
    const detail = await page.request.get(`/api/v1/packaging/projects/${projectId}`, {
      headers: auth,
    });
    expect(detail.ok()).toBe(true);
    const saved = (await detail.json()) as {
      units: Array<{ unitType: string }>;
    };
    expect(saved.units.map((item) => item.unitType)).toEqual(['CRATE']);

    // 图纸集 + DXF 导出
    const viewbar = page.getByTestId('packaging-viewbar');
    await viewbar.getByRole('button', { name: '图纸', exact: true }).click();
    await expect(page.locator('svg[aria-label="图纸集"]')).toBeVisible();
    await page.getByRole('button', { name: '导出' }).click();
    const dxfAudit = page.waitForRequest(
      (request) => request.url().includes('/export-events') && request.method() === 'POST',
    );
    const dxfPromise = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'DXF 图纸' }).click();
    const dxfDownload = await dxfPromise;
    expect(dxfDownload.suggestedFilename()).toMatch(/\.dxf$/);
    expect((await dxfAudit).postDataJSON()).toMatchObject({ format: 'dxf' });
    await expect(page.getByRole('menu')).toBeHidden();

    // 料单 CSV 只从顶栏导出
    await page.getByRole('button', { name: '导出' }).click();
    const bomPromise = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'BOM CSV' }).click();
    const bomDownload = await bomPromise;
    expect(bomDownload.suggestedFilename()).toMatch(/BOM\.csv$/);

    // 复制方案 → 新方案、名称追加「副本」、新编号
    const duplicate = await page.request.post(`/api/v1/packaging/projects/${projectId}/duplicate`, {
      headers: auth,
    });
    expect(duplicate.ok()).toBe(true);
    const copied = (await duplicate.json()) as {
      id: string;
      code: string;
      name: string;
    };
    duplicateId = copied.id;
    expect(copied.name).toBe(`${crateName} 副本`);
    expect(copied.code).not.toBe('');
    const copiedDetail = await page.request.get(`/api/v1/packaging/projects/${duplicateId}`, {
      headers: auth,
    });
    expect(copiedDetail.ok()).toBe(true);
    const copiedBody = (await copiedDetail.json()) as {
      units: Array<{ unitType: string }>;
    };
    expect(copiedBody.units).toHaveLength(1);

    // 打印当前方案
    await page.getByRole('button', { name: '打印', exact: true }).click();
    await expect(page).toHaveURL(/\/report$/);
    await expect(page.getByRole('heading', { name: '包装方案结构图与木材料单' })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: '木材料单', exact: true }).first(),
    ).toBeVisible();
    // 报告页只负责打印，BOM / 开料 CSV 统一从工作台顶栏导出
    await expect(page.getByRole('button', { name: '导出 BOM CSV' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '打印 / 另存 PDF' })).toBeVisible();
    await page.evaluate(() => {
      window.print = () => undefined;
    });
    const printAudit = page.waitForRequest(
      (request) => request.url().includes('/print-events') && request.method() === 'POST',
    );
    await page.getByRole('button', { name: '打印 / 另存 PDF' }).click();
    await printAudit;
  } finally {
    if (duplicateId) {
      await page.request.delete(`/api/v1/packaging/projects/${duplicateId}`, {
        headers: auth,
      });
    }
    if (projectId) {
      await page.request.delete(`/api/v1/packaging/projects/${projectId}`, {
        headers: auth,
      });
    } else {
      const list = await page.request.get('/api/v1/packaging/projects', {
        headers: auth,
        params: { keyword: crateName, page: 1, pageSize: 10 },
      });
      if (list.ok()) {
        const data = (await list.json()) as { items: Array<{ id: string }> };
        for (const item of data.items) {
          await page.request.delete(`/api/v1/packaging/projects/${item.id}`, {
            headers: auth,
          });
        }
      }
    }
  }
});

test('包装设计：铺板自动 / 手动、上限提示与木箱参数联动', async ({ page }) => {
  await login(page);
  await page.goto('/admin/packaging-design/new');
  await expect(page.getByTestId('packaging-workbench')).toBeVisible();
  await expect(page.getByText('可用包装结构')).toBeVisible();
  await expect(page.getByRole('button', { name: '保存', exact: true })).toBeDisabled();

  await expect(page.locator('[data-welcome-ready="true"]')).toBeVisible();
  await page.getByRole('button', { name: /开始设计：托盘/ }).click();
  const unitPanel = page.getByRole('complementary', { name: '单元面板' });
  const toolPanel = page.getByRole('complementary', { name: '工具面板' });
  await expect(unitPanel).toBeVisible();
  await expect(page.getByRole('button', { name: '保存', exact: true })).toBeEnabled();
  await expect(toolPanel.getByLabel('上铺板模式')).toContainText('自动');
  // 爆炸程度：切到 3D 后调到 50%，切换模板后应复位为 0
  const viewbar = page.getByTestId('packaging-viewbar');
  await viewbar.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.getByLabel('爆炸程度')).toHaveValue('0');
  await page.getByLabel('爆炸程度').fill('50');

  // 自动 → 手动：初值取模板默认 5，右栏「构件」页同步
  await toolPanel.getByLabel('上铺板模式').click();
  await page.getByRole('option', { name: '手动' }).click();
  await expect(toolPanel.getByLabel('上铺板数量')).toHaveValue('5');
  await toolPanel.getByLabel('上铺板数量').fill('6');
  await toolPanel.getByRole('tab', { name: '构件', exact: true }).click();
  await expect(toolPanel.getByLabel('第 1 行数量')).toHaveValue('6');
  await expect(toolPanel.getByText('手动', { exact: true }).first()).toBeVisible();
  await toolPanel.getByRole('tab', { name: '参数', exact: true }).click();

  // 超出上限：显式提示，构件按 10 计算
  await toolPanel.getByLabel('上铺板数量').fill('12');
  await expect(toolPanel.getByText(/手动上限 10 块/)).toBeVisible();
  await toolPanel.getByRole('tab', { name: '构件', exact: true }).click();
  await expect(toolPanel.getByLabel('第 1 行数量')).toHaveValue('10');
  await toolPanel.getByRole('tab', { name: '参数', exact: true }).click();

  // 托盘长宽变化：构件长度重算
  await toolPanel.getByLabel('长度（mm）').fill('1300');
  await toolPanel.getByRole('tab', { name: '构件', exact: true }).click();
  await expect(toolPanel.getByLabel('第 1 行长度')).toHaveValue('1300');

  // 结论卡：载荷变化驱动等级；集中载荷降为可用
  await toolPanel.getByRole('tab', { name: '校验', exact: true }).click();
  await expect(toolPanel.getByText('优良', { exact: true })).toBeVisible();
  await toolPanel.getByRole('tab', { name: '参数', exact: true }).click();
  await toolPanel.getByLabel('目标载荷（kg）').fill('1000');
  await toolPanel.getByRole('tab', { name: '校验', exact: true }).click();
  await expect(toolPanel.getByText('需调整', { exact: true })).toBeVisible();
  await toolPanel.getByRole('tab', { name: '参数', exact: true }).click();
  await toolPanel.getByLabel('目标载荷（kg）').fill('400');
  await toolPanel.getByRole('tab', { name: '校验', exact: true }).click();
  await expect(toolPanel.getByText('优良', { exact: true })).toBeVisible();
  await toolPanel.getByRole('tab', { name: '参数', exact: true }).click();
  await toolPanel.getByLabel('载荷形式').click();
  await page.getByRole('option', { name: '集中' }).click();
  await toolPanel.getByRole('tab', { name: '校验', exact: true }).click();
  await expect(toolPanel.getByText('可用', { exact: true })).toBeVisible();
  await toolPanel.getByRole('button', { name: '收起右栏' }).click();

  // 木箱：先展开收起态左栏，再切换目录；参数分组与外尺寸完整推导
  await unitPanel.getByRole('button', { name: '展开目录，选择结构类型' }).click();
  await unitPanel.getByRole('button', { name: '普通木箱 · 普通木箱 G 型' }).click();
  await expect(page.getByLabel('爆炸程度')).toHaveValue('0');
  await expect(toolPanel.getByLabel('面板厚（mm）')).toHaveValue('15');
  await expect(toolPanel.getByLabel('底板厚（mm）')).toHaveValue('15');
  await expect(toolPanel.getByLabel('底部支承（mm）')).toHaveValue('90');
  await expect(toolPanel.getByLabel('框架厚度（mm）')).toHaveValue('90');
  await toolPanel.getByLabel('内长（mm）').fill('1000');
  await expect(toolPanel.getByText('1210 × 1010 × 1020 mm')).toBeVisible();
  await expect(page.getByText(/1210 × 1010 × 1020 mm/).first()).toBeVisible();

  // 滑木箱：目录分组、滑木数量与外尺寸
  await unitPanel.getByRole('button', { name: '滑木箱 · 滑木箱 G 型' }).click();
  await expect(toolPanel.getByLabel('滑木数量')).toHaveValue('3');
  await expect(toolPanel.getByLabel('滑木宽度（mm）')).toHaveValue('90');
  await expect(toolPanel.getByText('1410 × 1010 × 1020 mm')).toBeVisible();

  // 钢带箱：无框架、钢带数量 / 宽度 / 方向与外尺寸
  await unitPanel.getByRole('button', { name: '钢带箱 · 钢带箱 G 型' }).click();
  await expect(toolPanel.getByLabel('框架厚度（mm）')).toHaveValue('0');
  await expect(toolPanel.getByLabel('钢带数量（道）')).toHaveValue('4');
  await expect(toolPanel.getByLabel('钢带宽度模式')).toContainText('自动');
  await expect(toolPanel.getByLabel('钢带宽度（手动，mm）')).toHaveValue('30');
  await expect(toolPanel.getByLabel('钢带方向')).toContainText('横向');
  await expect(toolPanel.getByText('1230 × 830 × 1020 mm')).toBeVisible();
  await toolPanel.getByLabel('钢带方向').click();
  await page.getByRole('option', { name: '纵横' }).click();
  await expect(toolPanel.getByLabel('钢带方向')).toContainText('纵横');

  // 框架箱：默认无面板、盖板有、框架尺寸与面板覆盖
  await unitPanel.getByRole('button', { name: '框架箱 · 框架箱 G 型' }).click();
  await expect(toolPanel.getByLabel('框架厚度（mm）')).toHaveValue('90');
  await expect(toolPanel.getByLabel('滑木宽度（mm）')).toHaveValue('90');
  await expect(toolPanel.getByLabel('面板覆盖')).toContainText('无');
  await expect(toolPanel.getByLabel('盖板')).toContainText('有');
  await expect(toolPanel.getByText('1380 × 980 × 1110 mm')).toBeVisible();
  await toolPanel.getByLabel('面板覆盖').click();
  await page.getByRole('option', { name: '侧端' }).click();
  await expect(toolPanel.getByLabel('面板覆盖')).toContainText('侧端');
  await expect(toolPanel.getByText('1410 × 1010 × 1110 mm')).toBeVisible();

  // 围板：每层四块围板、层数与外尺寸
  await unitPanel.getByRole('button', { name: '围板 · 围板 G 型' }).click();
  await expect(toolPanel.getByLabel('单层高度（mm）')).toHaveValue('200');
  await expect(toolPanel.getByLabel('板厚（mm）')).toHaveValue('8');
  await expect(toolPanel.getByLabel('铰链数量 / 层')).toHaveValue('4');
  await expect(toolPanel.getByText('1216 × 816 × 200 mm')).toBeVisible();
  await toolPanel.getByLabel('层数').fill('2');
  await expect(toolPanel.getByText('1216 × 816 × 400 mm')).toBeVisible();

  // 垫木：平行排列外宽随数量累加
  await unitPanel.getByRole('button', { name: '垫木 · 垫木 G 型' }).click();
  await expect(toolPanel.getByLabel('长度（mm）')).toHaveValue('1200');
  await expect(toolPanel.getByLabel('宽度（mm）')).toHaveValue('90');
  await expect(toolPanel.getByLabel('厚度（mm）')).toHaveValue('90');
  await expect(toolPanel.getByLabel('数量', { exact: true })).toHaveValue('3');
  await expect(toolPanel.getByText('1200 × 270 × 90 mm')).toBeVisible();
  await toolPanel.getByLabel('数量', { exact: true }).fill('4');
  await expect(toolPanel.getByText('1200 × 360 × 90 mm')).toBeVisible();

  // ExPak：舌槽 / 折叠钢边默认值、折叠铰链 BOM 与钢带详图说明
  await unitPanel.getByRole('button', { name: 'ExPak 箱 · ExPak-P 套筒箱' }).click();
  await expect(toolPanel.getByLabel('舌槽')).toContainText('有');
  await expect(toolPanel.getByLabel('折叠钢边')).toContainText('有');
  // 构件来源按 ExPak 派生判定：全部为自动，不应被木箱派生误判为手动覆盖
  await toolPanel.getByRole('tab', { name: '构件', exact: true }).click();
  await expect(toolPanel.locator('table').getByText('手动', { exact: true })).toHaveCount(0);
  await toolPanel.getByRole('tab', { name: '料单', exact: true }).click();
  await expect(toolPanel.getByText('铰链（折叠钢带）')).toBeVisible();
  await page
    .getByTestId('packaging-viewbar')
    .getByRole('button', { name: '图纸', exact: true })
    .click();
  await page.getByRole('button', { name: '钢带详图', exact: true }).click();
  await expect(page.getByText('舌槽：有（板边舌头均布）')).toBeVisible();
  await expect(page.getByText('折叠钢边：有（4 处铰链）')).toBeVisible();
});

test('包装设计：方案库、右栏统一面板、自动宽屏、撤销重做、草稿恢复与分屏', async ({
  page,
}) => {
  await login(page);

  await page.goto('/admin/packaging-design');
  await expect(page.getByText('关键字', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '新建包装方案', exact: true })).toBeVisible();

  await page.getByRole('link', { name: '新建包装方案', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/packaging-design\/new$/);
  await expect(page.getByTestId('packaging-workbench')).toBeVisible();
  const unitPanel = page.getByRole('complementary', { name: '单元面板' });
  await expect(unitPanel).toHaveCount(0);
  await expect(page.getByRole('complementary', { name: '单元树' })).toHaveCount(0);
  await expect(page.getByText('可用包装结构')).toBeVisible();
  await expect(page.getByRole('button', { name: '保存', exact: true })).toBeDisabled();
  await expect(page.locator('[data-welcome-ready="true"]')).toBeVisible();
  await page.getByRole('button', { name: /开始设计：托盘/ }).click();
  await expect(unitPanel).toBeVisible();
  await expect(page.getByRole('button', { name: '保存', exact: true })).toBeEnabled();

  // 2D 画布框保持在画布内；2D / 3D 共用同一框
  const canvas = page.getByTestId('workbench-canvas');
  const frame = page.getByTestId('viewport-frame');
  await expect(frame).toBeVisible();
  // 等右栏宽度过渡结束，再在同一帧内取坐标，避免动画过程中测量
  await page.waitForTimeout(300);
  const boxes = await page.evaluate(() => {
    const read = (selector: string): { x: number; y: number; width: number; height: number } => {
      const rect = document.querySelector(selector)!.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    };
    return {
      canvas: read('[data-testid="workbench-canvas"]'),
      frame: read('[data-testid="viewport-frame"]'),
    };
  });
  expect(boxes.frame.x).toBeGreaterThanOrEqual(boxes.canvas.x);
  expect(boxes.frame.x + boxes.frame.width).toBeLessThanOrEqual(
    boxes.canvas.x + boxes.canvas.width,
  );
  expect(boxes.frame.y + boxes.frame.height).toBeLessThanOrEqual(
    boxes.canvas.y + boxes.canvas.height,
  );

  // 选模板后右栏自动打开；先收起，验证关闭态工具条卡
  const toolPanel = page.getByRole('complementary', { name: '工具面板' });
  await expect(toolPanel).toBeVisible();
  await toolPanel.getByRole('button', { name: '收起右栏' }).click();
  const rail = page.getByRole('complementary', { name: '工具条' });
  await expect(rail).toBeVisible();
  await expect(canvas.getByRole('complementary', { name: '工具条' })).toBeVisible();
  expect(await rail.evaluate((element) => getComputedStyle(element).position)).toBe('absolute');
  await rail.getByRole('button', { name: '参数' }).click();
  await expect(toolPanel).toBeVisible();
  await expect(toolPanel.getByRole('tab')).toHaveCount(6);
  for (const name of ['方案', '参数', '构件', '料单', '开料', '校验']) {
    await expect(toolPanel.getByRole('tab', { name, exact: true })).toBeVisible();
  }
  await expect(toolPanel.getByRole('button', { name: '收起右栏' })).toBeVisible();
  await expect(toolPanel.getByRole('button', { name: '关闭' })).toHaveCount(0);
  await expect(rail).toHaveCount(0);
  await expect(toolPanel.getByRole('tab', { name: '参数', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // 无底部入口；宽表页签自动加宽并收起左栏，离开恢复
  await expect(page.getByTestId('bottom-launcher')).toHaveCount(0);
  await expect(page.getByRole('region', { name: '底部面板' })).toHaveCount(0);
  await expect
    .poll(async () => (await toolPanel.boundingBox())!.width)
    .toBeCloseTo(560, 0);
  await toolPanel.getByRole('tab', { name: '构件', exact: true }).click();
  await expect.poll(async () => (await toolPanel.boundingBox())!.width).toBeGreaterThan(600);
  await expect(unitPanel.getByRole('button', { name: '展开目录，选择结构类型' })).toBeVisible();
  await toolPanel.getByRole('tab', { name: '校验', exact: true }).click();
  await expect.poll(async () => (await toolPanel.boundingBox())!.width).toBeCloseTo(560, 0);
  await expect(unitPanel.getByRole('button', { name: '展开目录，选择结构类型' })).toBeVisible();

  // 左边缘可拖宽（默认 560，向左拖 80 → 约 640）
  const panelBox = (await toolPanel.boundingBox())!;
  await page.mouse.move(panelBox.x + 3, panelBox.y + 120);
  await page.mouse.down();
  await page.mouse.move(panelBox.x + 3 - 80, panelBox.y + 120, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await toolPanel.boundingBox())!.width).toBeGreaterThan(600);

  await toolPanel.getByRole('button', { name: '收起右栏' }).click();
  await expect(toolPanel).toHaveCount(0);
  await expect(rail).toBeVisible();
  await rail.getByRole('button', { name: '方案' }).click();
  await expect(toolPanel.getByRole('tab', { name: '方案', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // 构件页：紧凑表 + 编辑
  await toolPanel.getByRole('tab', { name: '构件', exact: true }).click();
  const denseTable = toolPanel
    .locator('[data-slot="table-container"][data-density="dense"]')
    .first();
  await expect(denseTable).toBeVisible();
  expect(
    await denseTable
      .locator('[data-slot="table-head"]')
      .first()
      .evaluate((element) => getComputedStyle(element).fontSize),
  ).toBe('12px');
  expect(
    await denseTable
      .locator('[data-slot="table-row"]')
      .nth(1)
      .evaluate((element) => getComputedStyle(element).height),
  ).toBe('36px');

  // 顶栏撤销 / 重做按钮 + 键盘撤销 / 重做
  const undoButton = page.getByRole('button', { name: '撤销', exact: true });
  const redoButton = page.getByRole('button', { name: '重做', exact: true });
  await expect(undoButton).toBeDisabled();
  await expect(redoButton).toBeDisabled();
  const quantity = page.getByLabel('第 1 行数量');
  await quantity.fill('6');
  await expect(quantity).toHaveValue('6');
  await expect(undoButton).toBeEnabled();
  await expect(redoButton).toBeDisabled();
  await canvas.click({ position: { x: 6, y: 6 } });
  await undoButton.click();
  await expect(quantity).toHaveValue('5');
  await expect(redoButton).toBeEnabled();
  await redoButton.click();
  await expect(quantity).toHaveValue('6');
  await page.keyboard.press('Control+z');
  await expect(quantity).toHaveValue('5');
  await page.keyboard.press('Control+Shift+z');
  await expect(quantity).toHaveValue('6');

  // 选中构件后切换材料：短暂隐藏选中高亮，让材料效果可见，随后自动恢复
  const viewbar = page.getByTestId('packaging-viewbar');
  await viewbar.getByRole('button', { name: '3D', exact: true }).click();
  const viewer3d = page.getByTestId('viewer-3d');
  await expect(viewer3d).toBeVisible();
  await denseTable.locator('tbody tr').first().locator('td').first().click();
  await expect(denseTable.locator('tbody tr').first()).toHaveAttribute('data-state', 'selected');
  await expect(viewer3d).toHaveAttribute('data-selection-highlight', 'visible');
  const materialTrigger = denseTable.getByLabel('第 1 行材料');
  const currentMaterial = (await materialTrigger.innerText()).trim();
  await materialTrigger.click();
  const materialOptions = page.getByRole('option');
  const optionCount = await materialOptions.count();
  let changedMaterial = false;
  for (let index = 0; index < optionCount; index += 1) {
    const option = materialOptions.nth(index);
    if ((await option.innerText()).trim() !== currentMaterial) {
      await option.click();
      changedMaterial = true;
      break;
    }
  }
  expect(changedMaterial).toBe(true);
  await expect(viewer3d).toHaveAttribute('data-selection-highlight', 'suppressed');
  await expect(viewer3d).toHaveAttribute('data-selection-highlight', 'visible', {
    timeout: 3000,
  });

  // 本机草稿（800ms 防抖）→ 刷新后恢复
  await expect(quantity).toHaveValue('6');
  await page.waitForTimeout(900);
  await page.reload();
  await expect(page.getByText(/发现本机草稿/)).toBeVisible();
  await page.getByRole('button', { name: '恢复草稿' }).click();
  // 成功提示为画布顶部 Toast，约 2.5s 后自动消失
  const restoreToast = page.getByText('已恢复本机草稿');
  await expect(restoreToast).toBeVisible();
  await expect(restoreToast).toHaveCount(0, { timeout: 5000 });
  // 面板状态不随草稿恢复：重新打开构件页确认数量
  await rail.getByRole('button', { name: '构件' }).click();
  await expect(page.getByLabel('第 1 行数量')).toHaveValue('6');

  // 分屏：2D + 3D（模式在画布视图栏）
  await viewbar.getByRole('button', { name: '分屏', exact: true }).click();
  await expect(page.locator('svg[aria-label="包装工程图"]')).toBeVisible();
  await expect3DOrFallback(page);
  // 分屏下爆炸滑杆仍可用，作用于 3D 半窗
  await expect(viewbar.getByLabel('爆炸程度')).toBeVisible();
  await viewbar.getByLabel('爆炸程度').fill('40');
  await expect(viewbar.getByText('40%')).toBeVisible();
  // 分屏只保留「复位」，不显示加减缩放
  await expect(viewbar.getByRole('button', { name: '放大' })).toHaveCount(0);
  await expect(viewbar.getByRole('button', { name: '复位视图' })).toBeVisible();
});

test('包装设计：筛选无结果时展示清空筛选空态', async ({ page }) => {
  await login(page);
  await page.goto('/admin/packaging-design');

  await page.getByPlaceholder('方案名称 / 编号 / 客户名称').fill(`e2e-不存在-${Date.now()}`);
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page.getByText('没有符合条件的方案')).toBeVisible();
  await expect(page.getByRole('button', { name: '清空筛选' })).toBeVisible();
  // 顶部新建按钮仍在；筛选空态不渲染列表末尾新建卡片
  await expect(page.getByRole('link', { name: '新建包装方案', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '新建包装方案（列表末尾）' })).toHaveCount(0);

  await page.getByRole('button', { name: '清空筛选' }).click();
  await expect(page.getByText('没有符合条件的方案')).toHaveCount(0);
});

test('包装设计：窄画布视图栏不重叠', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await login(page);
  await page.goto('/admin/packaging-design/new');
  await expect(page.locator('[data-welcome-ready="true"]')).toBeVisible();
  await page.getByRole('button', { name: /开始设计：托盘/ }).click();

  const viewbar = page.getByTestId('packaging-viewbar');
  // 1024 宽 + 平台侧栏 + 左右面板 → 画布 <280px，视图栏为 narrow 两行
  await expect(viewbar.getByRole('button', { name: '2D', exact: true })).toBeVisible();
  await expect(viewbar.getByText(/mm ·/)).toBeVisible();

  // 切到 2D：方向收为下拉
  await viewbar.getByRole('button', { name: '2D', exact: true }).click();
  await expect(viewbar.getByLabel('2D 视图方向')).toBeVisible();

  // 展开左栏进一步压缩，仍保持下拉与两行布局
  const unitPanel = page.getByRole('complementary', { name: '单元面板' });
  await unitPanel.getByRole('button', { name: '展开目录，选择结构类型' }).click();
  await expect(viewbar.getByLabel('2D 视图方向')).toBeVisible();

  // 视图栏本身无横向溢出（极窄时由行内滚动承接）
  const overflow = await viewbar.evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
