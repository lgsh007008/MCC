import { expect, test } from '@playwright/test';

// 角色管理页（product/账号与权限.md R-账号与权限-006；product/平台布局.md「主从编辑页」）：
// 管理员经 /admin/roles 新建 / 编辑 / 复制 / 删除自定义角色，权限矩阵可选且保存成功。

test.use({ viewport: { width: 1280, height: 800 } });

test('角色管理：新建 / 编辑 / 复制 / 删除自定义角色', async ({ page }) => {
  const stamp = Date.now();
  const roleName = `E2E 调度 ${stamp}`;
  const roleCode = `E2E_DISPATCH_${stamp}`;
  const cloneName = `${roleName} 副本`;
  const cloneCode = `${roleCode}_COPY`;

  await page.goto('/login');
  await page.getByPlaceholder('请输入 11 位手机号').fill('13800000001');
  await page.getByPlaceholder('请输入密码').fill('Mcc@2026');
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/admin\/workbench$/);

  await page.goto('/admin/roles');
  await expect(page.getByRole('heading', { name: '角色' })).toBeVisible();

  // 新建：填写名称 / code；权限按页面展示，动作权限挂在所属页面行
  await page.getByRole('button', { name: '新建', exact: true }).click();
  await page.getByLabel('名称').fill(roleName);
  await page.getByLabel('code（创建后不可改）').fill(roleCode);
  await expect(page.getByRole('tab', { name: '功能权限' })).toBeVisible();
  await expect(page.getByRole('checkbox').first()).toBeVisible();
  await expect(page.getByRole('group', { name: '其他权限' })).toHaveCount(0);
  // 材料毛利不单独成块，挂在销售单行；勾选后随角色保存
  const profitCheckbox = page.getByRole('checkbox', { name: '材料毛利' });
  await expect(profitCheckbox).toBeVisible();
  await profitCheckbox.check();
  await page.getByRole('checkbox').first().check();
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('角色已创建')).toBeVisible();
  await expect(page.getByText(roleName, { exact: true })).toBeVisible();

  // 选中新角色后验证两个 Tab：数据范围只展示已授权动作；功能权限矩阵保持原样
  await page.getByText(roleName, { exact: true }).click();
  await expect(page.getByRole('heading', { name: roleName })).toBeVisible();
  await page.getByRole('tab', { name: '数据范围' }).click();
  await expect(page.getByRole('tab', { name: '数据范围' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByText(/数据范围只收窄|还没有数据类功能权限/)).toBeVisible();
  await page.getByRole('tab', { name: '功能权限' }).click();
  await expect(profitCheckbox).toBeVisible();

  // 编辑：修改描述后保存
  await page.getByRole('button', { name: '编辑', exact: true }).click();
  const description = `E2E 角色描述 ${stamp}`;
  await page.getByLabel('描述').fill(description);
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByText('角色已保存', { exact: false })).toBeVisible();
  await expect(page.getByText(new RegExp(description))).toBeVisible();

  // 启用 / 停用是标题区独立操作，不进入编辑表单
  await page.getByRole('button', { name: '停用', exact: true }).click();
  const stopConfirm = page.getByRole('alertdialog');
  await expect(stopConfirm).toBeVisible();
  await stopConfirm.getByRole('button', { name: '停用', exact: true }).click();
  await expect(page.getByText('角色已停用')).toBeVisible();
  await expect(page.getByRole('button', { name: '启用', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '启用', exact: true }).click();
  await expect(page.getByText('角色已启用')).toBeVisible();

  // 复制：详情头「复制」打开弹窗
  await page.getByRole('button', { name: '复制', exact: true }).click();
  const cloneDialog = page.getByRole('dialog');
  await expect(cloneDialog).toBeVisible();
  await cloneDialog.getByLabel('名称').fill(cloneName);
  await cloneDialog.getByLabel('code（创建后不可改）').fill(cloneCode);
  await cloneDialog.getByRole('button', { name: '复制', exact: true }).click();
  await expect(page.getByText('角色已复制')).toBeVisible();

  // 删除：先删副本，再删原角色
  for (const name of [cloneName, roleName]) {
    await page.getByText(name, { exact: true }).click();
    await page.getByRole('button', { name: '删除', exact: true }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: '删除', exact: true }).click();
    await expect(page.getByText('角色已删除')).toBeVisible();
  }
  await expect(page.getByText(roleName, { exact: true })).toHaveCount(0);
  await expect(page.getByText(cloneName, { exact: true })).toHaveCount(0);
});
