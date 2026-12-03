import { expect, test } from '@playwright/test';

// 邀请弹窗操作反馈（product/平台布局.md「操作反馈规范」；product/账号与权限.md R-007）：
// 弹窗保持打开时，生成成功与复制结果必须显示在弹窗内，不得写到页面。

test.use({
  viewport: { width: 1280, height: 900 },
  permissions: ['clipboard-read', 'clipboard-write'],
});

test('账号管理：修改姓名后列表与头像菜单同步', async ({ page }) => {
  const stamp = Date.now();
  const renamed = `E2E管理员${stamp}`;
  const rowOf = (text: string) => page.getByRole('row').filter({ hasText: text }).first();

  await page.goto('/login');
  await page.getByPlaceholder('请输入 11 位手机号').fill('13800000001');
  await page.getByPlaceholder('请输入密码').fill('Mcc@2026');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/admin/);

  await page.goto('/admin/users');
  await rowOf('admin').getByRole('button', { name: '修改姓名' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('姓名').fill(renamed);
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('姓名已修改')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: renamed })).toBeVisible();

  // 本人改名后刷新会话，头像菜单立即显示新姓名
  await page.getByRole('button', { name: '账号菜单' }).click();
  await expect(page.getByRole('menu').getByText(`${renamed} · 管理员`)).toBeVisible();
  await page.keyboard.press('Escape');

  // 还原姓名，避免影响后续用例
  await page.getByRole('row').filter({ hasText: renamed }).first().getByRole('button', { name: '修改姓名' }).click();
  const restoreDialog = page.getByRole('dialog');
  await restoreDialog.getByLabel('姓名').fill('admin');
  await restoreDialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('姓名已修改')).toBeVisible();
});

test('邀请弹窗：生成与复制结果都在弹窗内提示', async ({ page }) => {
  const stamp = Date.now();
  const roleName = `E2E 邀请角色 ${stamp}`;
  const roleCode = `E2E_INVITE_${stamp}`;

  await page.goto('/login');
  await page.getByPlaceholder('请输入 11 位手机号').fill('13800000001');
  await page.getByPlaceholder('请输入密码').fill('Mcc@2026');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/admin/);

  // 邀请只能绑定自定义角色，先创建一个
  await page.goto('/admin/roles');
  await page.getByRole('button', { name: '新建', exact: true }).click();
  await page.getByLabel('名称').fill(roleName);
  await page.getByLabel('code（创建后不可改）').fill(roleCode);
  await page.getByRole('checkbox').first().check();
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('角色已创建')).toBeVisible();

  await page.goto('/admin/users');
  await page.getByRole('button', { name: '邀请加入' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: '邀请加入' })).toBeVisible();

  await dialog.getByLabel('角色').click();
  await page.getByRole('option', { name: roleName }).click();
  await dialog.getByRole('button', { name: '生成邀请链接' }).click();

  // 生成成功与复制结果都在弹窗内可见
  await expect(dialog.getByText('邀请已创建，请复制链接发给员工')).toBeVisible();
  await dialog.getByRole('button', { name: '复制链接' }).click();
  await expect(dialog.getByText('邀请链接已复制')).toBeVisible();
});
