import { describe, expect, it } from 'vitest';
import {
  HOME_PATH,
  HOME_TITLE,
  MAX_TABS,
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
): TabsState => {
  const tabs = [
    { path: homePath, title: HOME_TITLE, lastActiveAt: 0 },
    ...paths.map((path, index) => ({ path, title: path, lastActiveAt: index + 1 })),
  ];
  return { tabs, activePath: activePath ?? paths[paths.length - 1] ?? homePath, homePath };
};

describe('deriveTabTitle', () => {
  it('菜单名 + 面包屑各级标识拼接', () => {
    expect(deriveTabTitle('销售单', ['SO-2026-001', '编辑'], '/x')).toBe(
      '销售单 / SO-2026-001 / 编辑',
    );
    expect(deriveTabTitle('销售单', ['新建'], '/x')).toBe('销售单 / 新建');
    expect(deriveTabTitle('销售单', ['SO-2026-001'], '/x')).toBe('销售单 / SO-2026-001');
  });

  it('无页面标识时只显示菜单名', () => {
    expect(deriveTabTitle('销售单', [], '/x')).toBe('销售单');
  });

  it('菜单名与标识都为空时回退路径', () => {
    expect(deriveTabTitle('', [], '/admin/unknown')).toBe('/admin/unknown');
    expect(deriveTabTitle('  ', ['  '], '/admin/unknown')).toBe('/admin/unknown');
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
    });
    expect(next.tabs.map((tab) => tab.path)).toEqual([HOME_PATH, '/b']);
    expect(next.tabs[0]?.title).toBe(HOME_TITLE);
    expect(next.activePath).toBe('/b');
  });

  it('还原时当前路径不存在则回首页', () => {
    const next = tabsReducer(initialTabsState(), {
      type: 'restore',
      tabs: [{ path: '/a', title: 'A', lastActiveAt: 1 }],
      activePath: '/missing',
      homePath: HOME_PATH,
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
  it('initialTabsState 支持模块首页路径', () => {
    expect(initialTabsState('/admin/workbench')).toEqual({
      tabs: [{ path: '/admin/workbench', title: HOME_TITLE, lastActiveAt: 0 }],
      activePath: '/admin/workbench',
      homePath: '/admin/workbench',
    });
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
    };
    const next = tabsReducer(state, { type: 'set-home', path: '/admin/workbench' });
    expect(next.tabs.map((tab) => tab.path)).toEqual(['/admin/workbench', '/a']);
    expect(next.tabs[0]?.title).toBe(HOME_TITLE);
    expect(next.activePath).toBe('/admin/workbench');
    expect(next.homePath).toBe('/admin/workbench');
  });

  it('当前不在首页时不改变活动标签', () => {
    const state = stateWith(['/a'], '/a');
    const next = tabsReducer(state, { type: 'set-home', path: '/admin/workbench' });
    expect(next.activePath).toBe('/a');
    expect(next.tabs.map((tab) => tab.path)).toEqual(['/admin/workbench', '/a']);
  });

  it('首页路径未变化时返回原状态', () => {
    const state = initialTabsState();
    expect(tabsReducer(state, { type: 'set-home', path: HOME_PATH })).toBe(state);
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
