// 多标签页状态（product/平台布局.md「多标签页」；design/平台布局.md §1.6）：
// 纯逻辑集中在此（不依赖 React / 路由），便于单测；壳层只负责渲染与派发。

import { HOME_TITLE } from './nav';

// 通用首页（R-平台布局-005）：首页标签是语义槽位，路径与标题由租户首页配置解析；
// /admin 仍是通用首页与兜底路径。
export { HOME_TITLE };
export const HOME_PATH = '/admin';
/** 标签上限：超出时淘汰最久未使用的标签（首页不参与淘汰） */
export const MAX_TABS = 12;
/** 标题尚未就绪时的占位（刷新恢复、页面未注入面包屑）：不显示原始路径 */
export const PENDING_TAB_TITLE = '加载中…';
const STORAGE_KEY = 'mcc.tabs.v1';

export interface TabItem {
  path: string;
  title: string;
  /** 最近一次激活时间戳，用于 LRU 淘汰 */
  lastActiveAt: number;
}

export interface TabsState {
  tabs: TabItem[];
  activePath: string;
  /** 当前首页路径：通用首页 /admin 或租户指定的模块首页 */
  homePath: string;
  /** 当前首页标签标题：自定义名 / 模块显示名 /「首页」 */
  homeTitle: string;
}

export type TabsAction =
  | { type: 'sync'; path: string; title: string; now: number }
  | { type: 'close'; path: string }
  | { type: 'set-home'; path: string; title: string }
  | { type: 'restore'; tabs: TabItem[]; activePath: string; homePath: string; homeTitle: string }
  | { type: 'reset'; homePath?: string; homeTitle?: string };

const homeTab = (homePath: string, homeTitle: string): TabItem => ({
  path: homePath,
  title: homeTitle,
  lastActiveAt: 0,
});

const normalizeHomePath = (homePath: string | null | undefined): string =>
  homePath && homePath.startsWith('/') ? homePath : HOME_PATH;

const normalizeHomeTitle = (homeTitle: string | null | undefined): string =>
  homeTitle?.trim() || HOME_TITLE;

export function initialTabsState(
  homePath: string = HOME_PATH,
  homeTitle: string = HOME_TITLE,
): TabsState {
  const path = normalizeHomePath(homePath);
  const title = normalizeHomeTitle(homeTitle);
  return {
    tabs: [homeTab(path, title)],
    activePath: path,
    homePath: path,
    homeTitle: title,
  };
}

/** 标签标题：菜单项名 + 页面面包屑各级标识，以「 / 」拼接（如「销售单 / SO-2026-001 / 编辑」）。
 *  两者都未就绪时返回空串：由调用方保留已有标题或使用占位，不回退原始路径（避免刷新时显示路径串）。 */
export function deriveTabTitle(menuTitle: string, crumbTitles: string[]): string {
  const parts = [menuTitle, ...crumbTitles].map((title) => title.trim()).filter(Boolean);
  return parts.join(' / ');
}

/** 关闭标签后的落点：右邻 → 左邻 → 首页（供壳层导航，纯函数便于单测） */
export function nextPathAfterClose(state: TabsState, path: string): string | null {
  if (path === state.homePath) {
    return null;
  }
  const index = state.tabs.findIndex((tab) => tab.path === path);
  if (index < 0) {
    return null;
  }
  if (path !== state.activePath) {
    return null;
  }
  const rest = state.tabs.filter((tab) => tab.path !== path);
  return rest[index]?.path ?? rest[index - 1]?.path ?? state.homePath;
}

function sanitizeTabs(tabs: TabItem[], homePath: string, homeTitle: string): TabItem[] {
  const path = normalizeHomePath(homePath);
  const title = normalizeHomeTitle(homeTitle);
  const seen = new Set<string>([path]);
  const result: TabItem[] = [homeTab(path, title)];
  for (const tab of tabs) {
    if (
      !tab?.path ||
      seen.has(tab.path) ||
      // 通用首页不再是标签别名时，从旧会话标签中丢弃
      (path !== HOME_PATH && tab.path === HOME_PATH)
    ) {
      continue;
    }
    seen.add(tab.path);
    result.push({
      path: tab.path,
      title: tab.path === path ? title : tab.title?.trim() || PENDING_TAB_TITLE,
      lastActiveAt: Number(tab.lastActiveAt) || 0,
    });
  }
  if (result.length > MAX_TABS) {
    // 超限时保留首页 + 最近使用的若干个，保持原有顺序
    const keep = new Set(
      result
        .filter((tab) => tab.path !== path)
        .sort((a, b) => b.lastActiveAt - a.lastActiveAt)
        .slice(0, MAX_TABS - 1)
        .map((tab) => tab.path),
    );
    return result.filter((tab) => tab.path === path || keep.has(tab.path));
  }
  return result;
}

export function tabsReducer(state: TabsState, action: TabsAction): TabsState {
  switch (action.type) {
    case 'sync': {
      // 通用首页是模块首页的别名：不生成第二个首页标签
      const path = action.path === HOME_PATH ? state.homePath : action.path;
      const existing = state.tabs.find((tab) => tab.path === path);
      if (existing) {
        // 已存在：激活并刷新最近使用时间；标题随面包屑变化同步回写（首页标题由配置决定，不随页面标题变化）
        const title =
          path === state.homePath ? state.homeTitle : action.title.trim() || existing.title;
        return {
          ...state,
          tabs: state.tabs.map((tab) =>
            tab.path === path ? { ...tab, title, lastActiveAt: action.now } : tab,
          ),
          activePath: path,
        };
      }
      let tabs = [
        ...state.tabs,
        {
          path,
          title: action.title.trim() || PENDING_TAB_TITLE,
          lastActiveAt: action.now,
        },
      ];
      if (tabs.length > MAX_TABS) {
        const candidates = tabs.filter(
          (tab) => tab.path !== state.homePath && tab.path !== path,
        );
        if (candidates.length > 0) {
          const lru = candidates.reduce((a, b) => (b.lastActiveAt < a.lastActiveAt ? b : a));
          tabs = tabs.filter((tab) => tab.path !== lru.path);
        }
      }
      return { ...state, tabs, activePath: path };
    }
    case 'close': {
      if (
        action.path === state.homePath ||
        !state.tabs.some((tab) => tab.path === action.path)
      ) {
        return state;
      }
      const nextPath = nextPathAfterClose(state, action.path);
      return {
        ...state,
        tabs: state.tabs.filter((tab) => tab.path !== action.path),
        activePath: nextPath ?? state.activePath,
      };
    }
    case 'set-home': {
      const path = normalizeHomePath(action.path);
      const title = normalizeHomeTitle(action.title);
      if (path === state.homePath) {
        if (title === state.homeTitle) {
          return state;
        }
        // 路径未变、仅标题变化（如运营改了自定义名后刷新会话）：同步回写首页标签
        return {
          ...state,
          homeTitle: title,
          tabs: state.tabs.map((tab) => (tab.path === path ? { ...tab, title } : tab)),
        };
      }
      const rest = state.tabs.filter(
        (tab) => tab.path !== state.homePath && tab.path !== path,
      );
      return {
        tabs: [homeTab(path, title), ...rest],
        activePath: state.activePath === state.homePath ? path : state.activePath,
        homePath: path,
        homeTitle: title,
      };
    }
    case 'restore': {
      const path = normalizeHomePath(action.homePath);
      const title = normalizeHomeTitle(action.homeTitle);
      const tabs = sanitizeTabs(action.tabs ?? [], path, title);
      const activePath = tabs.some((tab) => tab.path === action.activePath)
        ? action.activePath
        : path;
      return { tabs, activePath, homePath: path, homeTitle: title };
    }
    case 'reset':
      return initialTabsState(
        action.homePath ?? state.homePath,
        action.homeTitle ?? state.homeTitle,
      );
  }
}

/** 会话内持久化（刷新保留；登出/改密后清空） */
export function loadTabs(): { tabs: TabItem[]; activePath: string } | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as { tabs?: TabItem[]; activePath?: string };
    if (!Array.isArray(parsed.tabs)) {
      return null;
    }
    return { tabs: parsed.tabs, activePath: parsed.activePath ?? HOME_PATH };
  } catch {
    return null;
  }
}

export function saveTabs(state: TabsState): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 存储不可用（隐私模式等）时静默降级为内存态
  }
}

export function clearTabsStorage(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // 同上
  }
}
