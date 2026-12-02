import { expect, test, type APIRequestContext } from '@playwright/test';

// 菜单设置拖拽（design/租户.md §7）：键盘拿起分组 → 下移 → 放下 → 保存，
// 服务端按当前顺序收到 10/20/30… 的归一化排序号；用例结束恢复原始设置。

const OPS_USERNAME = 'opsadmin';
const OPS_PASSWORD = 'Mcc@2026';

interface MenuNodeSetting {
  key: string;
  sort: number;
}

interface MenuItemView extends MenuNodeSetting {
  moduleKey: string;
  moduleActive: boolean;
  defaultSort: number;
  visible: boolean;
}

interface MenuGroupView extends MenuNodeSetting {
  label: string;
  defaultSort: number;
  visible: boolean;
  items: MenuItemView[];
}

interface MenuSettingsView {
  groups: MenuGroupView[];
}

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

async function getMenuSettings(
  request: APIRequestContext,
  opsToken: string,
  tenantId: string,
): Promise<MenuSettingsView> {
  const res = await request.get(`/api/v1/ops/tenants/${tenantId}/menu-settings`, {
    headers: { Authorization: `Bearer ${opsToken}` },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()) as MenuSettingsView;
}

async function putMenuSettings(
  request: APIRequestContext,
  opsToken: string,
  tenantId: string,
  view: MenuSettingsView,
): Promise<void> {
  const res = await request.put(`/api/v1/ops/tenants/${tenantId}/menu-settings`, {
    headers: { Authorization: `Bearer ${opsToken}` },
    data: {
      groups: view.groups.map(({ key, sort, visible }) => ({ key, sort, visible })),
      items: view.groups.flatMap((group) =>
        group.items.map(({ key, sort, visible }) => ({ key, sort, visible })),
      ),
    },
  });
  expect(res.ok()).toBeTruthy();
}

async function getAvailableModules(
  request: APIRequestContext,
  opsToken: string,
  tenantId: string,
): Promise<Set<string>> {
  const res = await request.get(`/api/v1/ops/tenants/${tenantId}/extension-modules`, {
    headers: { Authorization: `Bearer ${opsToken}` },
  });
  expect(res.ok()).toBeTruthy();
  const items = ((await res.json()) as { items: Array<{ moduleKey: string }> }).items;
  return new Set(items.map((item) => item.moduleKey));
}

const effectiveOrder = (groups: MenuGroupView[]): MenuGroupView[] =>
  [...groups].sort(
    (left, right) => left.sort - right.sort || left.defaultSort - right.defaultSort,
  );

// 页面展示范围：模块对租户可用，或模块当前已启用（已启用始终展示）。
const shownGroups = (
  groups: MenuGroupView[],
  available: ReadonlySet<string>,
): MenuGroupView[] =>
  effectiveOrder(groups).filter((group) =>
    group.items.some((item) => item.moduleActive || available.has(item.moduleKey)),
  );

test('菜单设置：只展示租户可用模块，键盘下移分组并归一化保存', async ({ page, request }) => {
  const opsToken = await loginOps(request);
  const tenantId = await findTenantId(request, opsToken, 'TN-00001');
  const original = await getMenuSettings(request, opsToken, tenantId);
  const available = await getAvailableModules(request, opsToken, tenantId);
  const before = shownGroups(original.groups, available);
  expect(before.length).toBeGreaterThan(1);
  const first = before[0]!;
  const second = before[1]!;

  try {
    await page.goto('/ops/login');
    await page.getByPlaceholder('请输入平台账号').fill(OPS_USERNAME);
    await page.getByPlaceholder('请输入密码').fill(OPS_PASSWORD);
    await page.getByRole('button', { name: '登录' }).click();
    await expect(page).toHaveURL(/\/ops\/tenants$/);

    await page.goto(`/ops/tenants/${tenantId}/menu-settings`);
    await expect(page.getByRole('heading', { name: '菜单设置' })).toBeVisible();

    const groupSection = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: '分组排序' }) });
    // 不可用模块（TN-00001 的包装设计）不出现在页面
    await expect(groupSection.getByRole('button', { name: /^拖动排序：/ })).toHaveCount(
      before.length,
    );
    const handle = groupSection.getByRole('button', {
      name: `拖动排序：${first.label}`,
    });
    await expect(handle).toBeVisible();
    // dnd-kit 挂载后才注入 role="button" / aria-roledescription="sortable" 与键盘监听；
    // dev 首次编译较慢，等属性就绪再按键，避免 Space 落在未绑定的普通按钮上。
    await expect(handle).toHaveAttribute('aria-roledescription', 'sortable');
    await handle.focus();
    await page.keyboard.press('Space');
    await expect(handle).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('ArrowDown');
    // dnd-kit 键盘传感器在 ArrowDown 后异步更新落点并播报；等播报指向下一组再放下，
    // 否则紧随其后的 Space 可能读到旧落点，分组原地不动。
    await expect(page.locator('[aria-live]').first()).toContainText(
      `droppable area ${second.key}`,
    );
    await page.keyboard.press('Space');

    // 放下后先确认页面顺序已经变化，再保存
    await expect
      .poll(() =>
        groupSection
          .getByRole('button', { name: /^拖动排序：/ })
          .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label'))),
      )
      .toEqual(
        [second, first, ...before.slice(2)].map((group) => `拖动排序：${group.label}`),
      );

    await page.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByText('菜单设置已保存')).toBeVisible();

    const saved = effectiveOrder((await getMenuSettings(request, opsToken, tenantId)).groups);
    expect(saved[0]!.key).toBe(second.key);
    expect(saved[1]!.key).toBe(first.key);
    expect(saved[0]!.sort).toBe(10);
    expect(saved[1]!.sort).toBe(20);
    // 未展示的分组也被提交（排在已展示分组之后），不会丢配置
    expect(saved).toHaveLength(original.groups.length);
    for (const group of saved) {
      const items = [...group.items].sort(
        (left, right) => left.sort - right.sort || left.defaultSort - right.defaultSort,
      );
      expect(items.map((item) => item.sort)).toEqual(items.map((_, index) => (index + 1) * 10));
    }
  } finally {
    await putMenuSettings(request, opsToken, tenantId, original);
  }
});

test('菜单设置：不同租户展示各自的可用模块（TN-00002 仅设计分组）', async ({
  page,
  request,
}) => {
  const opsToken = await loginOps(request);
  const tenantId = await findTenantId(request, opsToken, 'TN-00002');
  const original = await getMenuSettings(request, opsToken, tenantId);
  const available = await getAvailableModules(request, opsToken, tenantId);
  const before = shownGroups(original.groups, available);
  expect(before.map((group) => group.key)).toEqual(['design']);

  await page.goto('/ops/login');
  await page.getByPlaceholder('请输入平台账号').fill(OPS_USERNAME);
  await page.getByPlaceholder('请输入密码').fill(OPS_PASSWORD);
  await page.getByRole('button', { name: '登录' }).click();
  await expect(page).toHaveURL(/\/ops\/tenants$/);

  await page.goto(`/ops/tenants/${tenantId}/menu-settings`);
  await expect(page.getByRole('heading', { name: '菜单设置' })).toBeVisible();
  const groupSection = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '分组排序' }) });
  await expect(groupSection.getByRole('button', { name: '拖动排序：设计' })).toBeVisible();
  await expect(groupSection.getByRole('button', { name: /^拖动排序：/ })).toHaveCount(
    before.length,
  );
  await expect(groupSection.getByRole('button', { name: '拖动排序：销售' })).toHaveCount(0);
});
