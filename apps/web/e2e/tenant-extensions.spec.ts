import { expect, test, type APIRequestContext } from '@playwright/test';

// 租户扩展运营闭环（product/租户.md R-租户-004 / product/平台布局.md R-平台布局-003）：
// 运营在租户详情停用订单扩展 → 租户重新登录后菜单入口消失、订单接口 403
// → 运营启用后租户刷新会话，菜单与接口恢复。测试结束确保扩展恢复启用。

const OPS_USERNAME = 'opsadmin';
const OPS_PASSWORD = 'Mcc@2026';
const TENANT_PHONE = '13800000001';
const TENANT_PASSWORD = 'Mcc@2026';

async function loginOps(request: APIRequestContext): Promise<string> {
  const res = await request.post('/api/v1/ops/auth/login', {
    data: { username: OPS_USERNAME, password: OPS_PASSWORD, rememberMe: false },
  });
  expect(res.ok()).toBeTruthy();
  return ((await res.json()) as { accessToken: string }).accessToken;
}

async function findTenantId(
  request: APIRequestContext,
  opsToken: string,
  code: string,
): Promise<string> {
  const res = await request.get(`/api/v1/ops/tenants?code=${code}`, {
    headers: { Authorization: `Bearer ${opsToken}` },
  });
  expect(res.ok()).toBeTruthy();
  const items = ((await res.json()) as { items: Array<{ id: string; code: string }> }).items;
  const tenant = items.find((item) => item.code === code);
  expect(tenant).toBeTruthy();
  return tenant!.id;
}

async function findOrderExtensionId(
  request: APIRequestContext,
  opsToken: string,
  tenantId: string,
): Promise<string> {
  const res = await request.get(`/api/v1/ops/tenants/${tenantId}/extensions`, {
    headers: { Authorization: `Bearer ${opsToken}` },
  });
  expect(res.ok()).toBeTruthy();
  const items = ((await res.json()) as {
    items: Array<{ id: string; moduleKey: string }>;
  }).items;
  const extension = items.find((item) => item.moduleKey === 'order');
  expect(extension).toBeTruthy();
  return extension!.id;
}

async function setExtensionStatus(
  request: APIRequestContext,
  opsToken: string,
  tenantId: string,
  extensionId: string,
  status: 'active' | 'disabled',
): Promise<void> {
  const res = await request.patch(
    `/api/v1/ops/tenants/${tenantId}/extensions/${extensionId}/status`,
    {
      headers: { Authorization: `Bearer ${opsToken}` },
      data: { status },
    },
  );
  expect(res.ok()).toBeTruthy();
}

test('运营停用订单扩展后租户菜单与接口失效，启用后恢复', async ({ page, request }) => {
  const opsToken = await loginOps(request);
  const tenantId = await findTenantId(request, opsToken, 'TN-00001');
  const extensionId = await findOrderExtensionId(request, opsToken, tenantId);
  // 前置：确保订单扩展处于启用态，失败/上次中断也不会污染后续用例
  await setExtensionStatus(request, opsToken, tenantId, extensionId, 'active');

  try {
    // 平台登录 → 直达 TN-00001 详情
    await page.goto('/ops/login');
    await page.getByPlaceholder('请输入平台账号').fill(OPS_USERNAME);
    await page.getByPlaceholder('请输入密码').fill(OPS_PASSWORD);
    await page.getByRole('button', { name: '登录' }).click();
    await expect(page).toHaveURL(/\/ops\/tenants$/);
    await page.goto(`/ops/tenants/${tenantId}`);
    await expect(page.getByRole('heading', { name: '扩展功能', exact: true })).toBeVisible();

    const orderRow = page.getByRole('row', { name: /tn00001_order/ });
    await expect(orderRow).toContainText('启用');
    await orderRow.getByRole('button', { name: '停用', exact: true }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: '停用', exact: true })
      .click();
    await expect(page.getByText('扩展已停用')).toBeVisible();
    await expect(orderRow).toContainText('停用');

    // 接口：租户登录下发的扩展不含订单，订单接口被模块闸门拒绝
    const blockedLogin = await request.post('/api/v1/auth/login', {
      data: { phone: TENANT_PHONE, password: TENANT_PASSWORD, rememberMe: false },
    });
    expect(blockedLogin.ok()).toBeTruthy();
    const blocked = (await blockedLogin.json()) as {
      accessToken: string;
      extensions: Array<{ moduleKey: string }>;
    };
    expect(blocked.extensions.some((item) => item.moduleKey === 'order')).toBe(false);
    const blockedOrders = await request.get('/api/v1/sale-orders', {
      headers: { Authorization: `Bearer ${blocked.accessToken}` },
    });
    expect(blockedOrders.status()).toBe(403);
    expect(((await blockedOrders.json()) as { code: string }).code).toBe('FEATURE_DISABLED');

    // 菜单：租户重新登录后销售单入口消失，其他模块入口仍在
    await page.goto('/login');
    await page.getByPlaceholder('请输入 11 位手机号').fill(TENANT_PHONE);
    await page.getByPlaceholder('请输入密码').fill(TENANT_PASSWORD);
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/packaging-design$/);
    await expect(page.getByRole('link', { name: '销售单', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: '客户档案', exact: true })).toBeVisible();

    // 运营重新启用 → 租户刷新会话后菜单与接口恢复
    await setExtensionStatus(request, opsToken, tenantId, extensionId, 'active');
    await page.reload();
    await expect(page).toHaveURL(/\/admin\/packaging-design$/);
    await expect(page.getByRole('link', { name: '销售单', exact: true })).toBeVisible();

    const restoredLogin = await request.post('/api/v1/auth/login', {
      data: { phone: TENANT_PHONE, password: TENANT_PASSWORD, rememberMe: false },
    });
    expect(restoredLogin.ok()).toBeTruthy();
    const restored = (await restoredLogin.json()) as {
      accessToken: string;
      extensions: Array<{ moduleKey: string }>;
    };
    expect(restored.extensions.some((item) => item.moduleKey === 'order')).toBe(true);
    const restoredOrders = await request.get('/api/v1/sale-orders', {
      headers: { Authorization: `Bearer ${restored.accessToken}` },
    });
    expect(restoredOrders.status()).toBe(200);
  } finally {
    // 无论断言是否失败都恢复订单扩展，避免影响其他 E2E
    await setExtensionStatus(request, opsToken, tenantId, extensionId, 'active');
  }
});
