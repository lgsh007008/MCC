import { describe, expect, it } from 'vitest';
import {
  HOME_PATH,
  HOME_TITLE,
  MAX_TABS,
  PENDING_TAB_TITLE,
  deriveTabTitle,
  initialTabsState,
  nextPathAfterClose,
  tabsReducer,
  type TabsState,
} from './tabs';

const stateWith = (
  paths: string[],
  activePath?: string,
  homePath: string = HOME_PATH,
  homeTitle: string = HOME_TITLE,
): TabsState => {
  const tabs = [
    { path: homePath, title: homeTitle, lastActiveAt: 0 },
    ...paths.map((path, index) => ({ path, title: path, lastActiveAt: index + 1 })),
  ];
  return {
    tabs,
    activePath: activePath ?? paths[paths.length - 1] ?? homePath,
    homePath,
    homeTitle,
  };
};

describe('deriveTabTitle', () => {
  it('菜单名 + 面包屑各级标识拼接', () => {
    expect(deriveTabTitle('销售单', ['SO-2026-001', '编辑'])).toBe(
      '销售单 / SO-2026-001 / 编辑',
    );
    expect(deriveTabTitle('销售单', ['新建'])).toBe('销售单 / 新建');
    expect(deriveTabTitle('销售单', ['SO-2026-001'])).toBe('销售单 / SO-2026-001');
  });

  it('无页面标识时只显示菜单名', () => {
    expect(deriveTabTitle('销售单', [])).toBe('销售单');
  });

  it('菜单名与标识都未就绪时返回空串，不回退原始路径', () => {
    expect(deriveTabTitle('', [])).toBe('');
    expect(deriveTabTitle('  ', ['  '])).toBe('');
  });
});

describe('tabsReducer sync', () => {
  it('新路径追加标签并激活', () => {
    const next = tabsReducer(initialTabsState(), {
      type: 'sync',
      path: '/admin/sale-orders',
      title: '销售单',
      now: 10,
    });
    expect(next.tabs.map((tab) => tab.path)).toEqual([HOME_PATH, '/admin/sale-orders']);
    expect(next.activePath).toBe('/admin/sale-orders');
  });

  it('新标签标题为空时使用占位标题，不显示路径', () => {
    const next = tabsReducer(initialTabsState(), {
      type: 'sync',
      path: '/admin/sale-orders',
      title: '',
      now: 10,
    });
    expect(next.tabs.find((tab) => tab.path === '/admin/sale-orders')?.title).toBe(
      PENDING_TAB_TITLE,
    );
  });

  it('标题未就绪不覆盖已有标签标题（刷新会话恢复前）', () => {
    const state = stateWith(['/admin/workbench']);
    state.tabs = state.tabs.map((tab) =>
      tab.path === '/admin/workbench' ? { ...tab, title: '经营工作台' } : tab,
    );
    const next = tabsReducer(state, {
      type: 'sync',
      path: '/admin/workbench',
      title: '',
      now: 99,
    });
    expect(next.tabs.find((tab) => tab.path === '/admin/workbench')?.title).toBe('经营工作台');
  });

  it('模块首页模式下 /admin 视为首页别名，不生成第二个首页标签', () => {
    const state = initialTabsState('/admin/workbench');
    const next = tabsReducer(state, {
      type: 'sync',
      path: '/admin',
      title: '/admin',
      now: 5,
    });
    expect(next.tabs.map((tab) => tab.path)).toEqual(['/admin/workbench']);
    expect(next.activePath).toBe('/admin/workbench');
  });

  it('重复进入同一路径只激活并刷新最近使用时间', () => {
    const state = stateWith(['/admin/sale-orders', '/admin/sale-orders/new'], HOME_PATH);
    const next = tabsReducer(state, {
      type: 'sync',
      path: '/admin/sale-orders',
      title: '销售单',
      now: 99,
    });
    expect(next.tabs).toHaveLength(3);
    expect(next.activePath).toBe('/admin/sale-orders');
    expect(next.tabs.find((tab) => tab.path === '/admin/sale-orders')?.lastActiveAt).toBe(99);
  });

  it('超过上限时淘汰最久未使用且非首页的标签', () => {
    const paths = Array.from({ length: MAX_TABS - 1 }, (_, i) => `/admin/p${i + 1}`);
    const state = stateWith(paths, HOME_PATH);
    // 先把 p1 最近激活时间调成最小
    state.tabs = state.tabs.map((tab) =>
      tab.path === '/admin/p1' ? { ...tab, lastActiveAt: -1 } : tab,
    );
    const next = tabsReducer(state, {
      type: 'sync',
      path: '/admin/new',
      title: '新页面',
      now: 100,
    });
    expect(next.tabs).toHaveLength(MAX_TABS);
    expect(next.tabs.some((tab) => tab.path === '/admin/p1')).toBe(false);
    expect(next.tabs.some((tab) => tab.path === '/admin/new')).toBe(true);
    expect(next.tabs[0]?.path).toBe(HOME_PATH);
  });
});

describe('tabsReducer close', () => {
  it('关闭当前标签跳到右邻', () => {
    const state = stateWith(['/a', '/b', '/c'], '/b');
    const next = tabsReducer(state, { type: 'close', path: '/b' });
    expect(next.tabs.map((tab) => tab.path)).toEqual([HOME_PATH, '/a', '/c']);
    expect(next.activePath).toBe('/c');
  });

  it('关闭最右标签跳到左邻', () => {
    const state = stateWith(['/a', '/b', '/c'], '/c');
    const next = tabsReducer(state, { type: 'close', path: '/c' });
    expect(next.activePath).toBe('/b');
  });

  it('只有首页外的最后一个标签时回首页', () => {
    const state = stateWith(['/a'], '/a');
    const next = tabsReducer(state, { type: 'close', path: '/a' });
    expect(next.tabs.map((tab) => tab.path)).toEqual([HOME_PATH]);
    expect(next.activePath).toBe(HOME_PATH);
  });

  it('模块首页模式下关闭最后一个业务标签回模块首页', () => {
    const state = stateWith(['/a'], '/a', '/admin/workbench');
    const next = tabsReducer(state, { type: 'close', path: '/a' });
    expect(next.tabs.map((tab) => tab.path)).toEqual(['/admin/workbench']);
    expect(next.activePath).toBe('/admin/workbench');
  });

  it('关闭非当前标签不改变当前页', () => {
    const state = stateWith(['/a', '/b'], '/b');
    const next = tabsReducer(state, { type: 'close', path: '/a' });
    expect(next.activePath).toBe('/b');
    expect(next.tabs.map((tab) => tab.path)).toEqual([HOME_PATH, '/b']);
  });

  it('首页不可关闭', () => {
    const state = stateWith(['/a'], '/a');
    const next = tabsReducer(state, { type: 'close', path: HOME_PATH });
    expect(next).toBe(state);
  });
});

describe('tabsReducer restore / reset', () => {
  it('标题变化时经 sync 回写（页面面包屑后到）', () => {
    const state = tabsReducer(initialTabsState(), {
      type: 'sync',
      path: '/admin/sale-orders/new',
      title: '销售单',
      now: 1,
    });
    const next = tabsReducer(state, {
      type: 'sync',
      path: '/admin/sale-orders/new',
      title: '新建',
      now: 2,
    });
    expect(next.tabs.find((tab) => tab.path === '/admin/sale-orders/new')?.title).toBe('新建');
  });

  it('负载还原时校正非法数据并保证首页在首位', () => {
    const next = tabsReducer(initialTabsState(), {
      type: 'restore',
      tabs: [
        { path: '/b', title: 'B', lastActiveAt: 2 },
        { path: '/b', title: 'B 重复', lastActiveAt: 3 },
        { path: HOME_PATH, title: '不合法首页标题', lastActiveAt: 9 },
      ],
      activePath: '/b',
      homePath: HOME_PATH,
      homeTitle: HOME_TITLE,
    });
    expect(next.tabs.map((tab) => tab.path)).toEqual([HOME_PATH, '/b']);
    expect(next.tabs[0]?.title).toBe(HOME_TITLE);
    expect(next.activePath).toBe('/b');
  });

  it('还原时缺失标题的标签用占位，不显示路径', () => {
    const next = tabsReducer(initialTabsState(), {
      type: 'restore',
      tabs: [{ path: '/a', title: '', lastActiveAt: 1 }],
      activePath: '/a',
      homePath: HOME_PATH,
      homeTitle: HOME_TITLE,
    });
    expect(next.tabs.find((tab) => tab.path === '/a')?.title).toBe(PENDING_TAB_TITLE);
  });

  it('还原时当前路径不存在则回首页', () => {
    const next = tabsReducer(initialTabsState(), {
      type: 'restore',
      tabs: [{ path: '/a', title: 'A', lastActiveAt: 1 }],
      activePath: '/missing',
      homePath: HOME_PATH,
      homeTitle: HOME_TITLE,
    });
    expect(next.activePath).toBe(HOME_PATH);
  });

  it('模块首页模式下还原时丢弃旧 /admin 标签', () => {
    const next = tabsReducer(initialTabsState('/admin/workbench'), {
      type: 'restore',
      tabs: [
        { path: '/admin', title: '首页', lastActiveAt: 9 },
        { path: '/b', title: 'B', lastActiveAt: 2 },
      ],
      activePath: '/admin',
      homePath: '/admin/workbench',
      homeTitle: HOME_TITLE,
    });
    expect(next.tabs.map((tab) => tab.path)).toEqual(['/admin/workbench', '/b']);
    expect(next.activePath).toBe('/admin/workbench');
  });

  it('reset 回到仅首页', () => {
    const state = stateWith(['/a', '/b'], '/b');
    expect(tabsReducer(state, { type: 'reset' })).toEqual(initialTabsState());
  });
});

describe('tabsReducer set-home', () => {
  it('initialTabsState 支持模块首页路径与自动标题', () => {
    expect(initialTabsState('/admin/workbench')).toEqual({
      tabs: [{ path: '/admin/workbench', title: HOME_TITLE, lastActiveAt: 0 }],
      activePath: '/admin/workbench',
      homePath: '/admin/workbench',
      homeTitle: HOME_TITLE,
    });
  });

  it('initialTabsState 支持自定义首页标题', () => {
    expect(initialTabsState('/admin/workbench', '工作台')).toEqual({
      tabs: [{ path: '/admin/workbench', title: '工作台', lastActiveAt: 0 }],
      activePath: '/admin/workbench',
      homePath: '/admin/workbench',
      homeTitle: '工作台',
    });
  });

  it('sync 不覆盖首页标题，即使页面标题不同', () => {
    const state = initialTabsState('/admin/workbench', '工作台');
    const next = tabsReducer(state, {
      type: 'sync',
      path: '/admin/workbench',
      title: '经营工作台',
      now: 5,
    });
    expect(next.tabs.find((tab) => tab.path === '/admin/workbench')?.title).toBe('工作台');
    expect(next.homeTitle).toBe('工作台');
  });

  it('会话恢复后把首页槽位切到模块首页，并合并同路径标签', () => {
    const state: TabsState = {
      tabs: [
        { path: HOME_PATH, title: HOME_TITLE, lastActiveAt: 9 },
        { path: '/admin/workbench', title: '经营工作台', lastActiveAt: 3 },
        { path: '/a', title: '/a', lastActiveAt: 4 },
      ],
      activePath: HOME_PATH,
      homePath: HOME_PATH,
      homeTitle: HOME_TITLE,
    };
    const next = tabsReducer(state, {
      type: 'set-home',
      path: '/admin/workbench',
      title: '经营工作台',
    });
    expect(next.tabs.map((tab) => tab.path)).toEqual(['/admin/workbench', '/a']);
    expect(next.tabs[0]?.title).toBe('经营工作台');
    expect(next.activePath).toBe('/admin/workbench');
    expect(next.homePath).toBe('/admin/workbench');
    expect(next.homeTitle).toBe('经营工作台');
  });

  it('首页路径不变时只更新标题（运营改自定义名后刷新会话）', () => {
    const state = initialTabsState('/admin/workbench', '经营工作台');
    const next = tabsReducer(state, {
      type: 'set-home',
      path: '/admin/workbench',
      title: '工作台',
    });
    expect(next.homeTitle).toBe('工作台');
    expect(next.tabs[0]?.title).toBe('工作台');
  });

  it('当前不在首页时不改变活动标签', () => {
    const state = stateWith(['/a'], '/a');
    const next = tabsReducer(state, {
      type: 'set-home',
      path: '/admin/workbench',
      title: '经营工作台',
    });
    expect(next.activePath).toBe('/a');
    expect(next.tabs.map((tab) => tab.path)).toEqual(['/admin/workbench', '/a']);
  });

  it('首页路径与标题均未变化时返回原状态', () => {
    const state = initialTabsState();
    expect(
      tabsReducer(state, { type: 'set-home', path: HOME_PATH, title: HOME_TITLE }),
    ).toBe(state);
  });
});

describe('首页标题持久化', () => {
  it('restore 用传入标题覆盖存储的首页标题', () => {
    const next = tabsReducer(initialTabsState(), {
      type: 'restore',
      tabs: [
        { path: '/b', title: 'B', lastActiveAt: 2 },
        { path: HOME_PATH, title: '旧标题', lastActiveAt: 9 },
      ],
      activePath: HOME_PATH,
      homePath: HOME_PATH,
      homeTitle: '工作台',
    });
    expect(next.tabs[0]?.title).toBe('工作台');
    expect(next.homeTitle).toBe('工作台');
    expect(next.tabs.map((tab) => tab.path)).toEqual([HOME_PATH, '/b']);
  });

  it('reset 保留当前首页路径与标题', () => {
    const state = stateWith(['/a'], '/a', '/admin/workbench', '工作台');
    const next = tabsReducer(state, { type: 'reset' });
    expect(next.homePath).toBe('/admin/workbench');
    expect(next.homeTitle).toBe('工作台');
    expect(next.tabs).toEqual([
      { path: '/admin/workbench', title: '工作台', lastActiveAt: 0 },
    ]);
  });
});

describe('nextPathAfterClose', () => {
  it('非当前标签返回 null（无需导航）', () => {
    const state = stateWith(['/a', '/b'], '/b');
    expect(nextPathAfterClose(state, '/a')).toBeNull();
  });

  it('当前标签返回右邻', () => {
    const state = stateWith(['/a', '/b', '/c'], '/b');
    expect(nextPathAfterClose(state, '/b')).toBe('/c');
  });
});
