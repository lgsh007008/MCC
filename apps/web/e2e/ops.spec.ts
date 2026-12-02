import { expect, test } from '@playwright/test';

// 平台运营后台冒烟（design/平台布局.md §1.9 / design/租户.md §6）：
// 平台登录 → 租户列表 → 套餐页 → 两步开通（租户 + 首管理员）→ 平台审计 → 退出。
// 账号：seed 初始化 opsadmin / Mcc@2026。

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

test('平台运营：登录 → 租户列表 → 开通租户 → 平台审计', async ({ page }) => {
  const tenantName = `e2e-租户-${Date.now()}`;
  const adminPhone = `139${String(Date.now()).slice(-8)}`;

  await page.goto('/ops/login');
  await expect(page.getByRole('heading', { name: '平台运营登录' })).toBeVisible();
  await page.getByPlaceholder('请输入平台账号').fill('opsadmin');
  await page.getByPlaceholder('请输入密码').fill('Mcc@2026');
  await page.getByRole('button', { name: '登录' }).click();

  await expect(page).toHaveURL(/\/ops\/tenants$/);
  await expect(page.getByRole('columnheader', { name: '编号' })).toBeVisible();
  // 租户数量会随 e2e 运行累积，先按编号筛选，避免默认租户被分页挤出第一页
  await page.getByPlaceholder('TN-00001').fill('TN-00001');
  await page.getByRole('button', { name: '查询' }).click();
  await expect(page.getByRole('cell', { name: 'TN-00001', exact: true })).toBeVisible();

  // 套餐页：标准版可见
  await page.getByRole('link', { name: '套餐管理' }).click();
  await expect(page).toHaveURL(/\/ops\/plans$/);
  await expect(page.getByRole('cell', { name: '标准版', exact: true }).first()).toBeVisible();

  // 开通租户：先建租户，再建首管理员
  await page.getByRole('link', { name: '租户管理' }).click();
  await expect(page).toHaveURL(/\/ops\/tenants$/);
  await page.getByRole('button', { name: '开通租户' }).click();
  await expect(page).toHaveURL(/\/ops\/tenants\/new$/);
  await page.getByLabel('租户名称').fill(tenantName);
  await page.getByLabel('套餐').click();
  await page.getByRole('option', { name: /标准版/ }).click();
  await page.getByLabel('姓名', { exact: true }).fill('admin');
  await page.getByLabel('手机号', { exact: true }).fill(adminPhone);
  await page.getByLabel('初始密码', { exact: true }).fill('Secret#12345');
  await page.getByRole('button', { name: '开通', exact: true }).click();

  await expect(page).toHaveURL(/\/ops\/tenants\/[0-9a-z-]+$/);
  await expect(page.getByText(tenantName, { exact: false })).toBeVisible();
  await expect(page.getByText('admin', { exact: true })).toBeVisible();

  // 操作分工（R-租户-001 / R-租户-002）：编辑在详情「租户信息」区；改套餐与启停在列表行
  await expect(page.getByRole('heading', { name: '租户信息' })).toBeVisible();
  await expect(page.getByRole('button', { name: '编辑', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '改套餐', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '停用', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: '返回列表' }).click();
  await expect(page).toHaveURL(/\/ops\/tenants$/);
  await page.getByPlaceholder('租户名称').fill(tenantName);
  await page.getByRole('button', { name: '查询' }).click();
  const tenantRow = page.getByRole('row').filter({ hasText: tenantName });
  await expect(tenantRow.getByRole('button', { name: '改套餐', exact: true })).toBeVisible();
  await expect(tenantRow.getByRole('button', { name: '编辑', exact: true })).toHaveCount(0);

  // 改套餐弹窗可在列表内打开（原详情页能力迁入列表）
  await tenantRow.getByRole('button', { name: '改套餐', exact: true }).click();
  await expect(page.getByText('修改套餐', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.getByText('修改套餐', { exact: true })).toHaveCount(0);

  // 平台审计：开通租户已落库，目标租户快照可见
  await page.getByRole('link', { name: '平台审计' }).click();
  await expect(page).toHaveURL(/\/ops\/audit-logs$/);
  await expect(page.getByRole('columnheader', { name: '目标租户' })).toBeVisible();
  await expect(page.getByText(tenantName, { exact: false }).first()).toBeVisible();

  // 退出登录 → 回平台登录页
  await page.getByRole('button', { name: '平台账号菜单' }).click();
  await page.getByText('退出登录', { exact: true }).click();
  await expect(page).toHaveURL(/\/ops\/login$/);
});
