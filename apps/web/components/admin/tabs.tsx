'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeftIcon, ChevronRightIcon, RefreshCwIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { refreshSession } from '@/lib/api';
import { findNavByPath, resolveHomePath, resolveHomeTitle, visibleNavGroups } from '@/lib/nav';
import {
  authSession,
  currentExtensions,
  currentFeatures,
  currentHomeMode,
  currentHomeModuleKey,
  currentHomeTabTitle,
  currentMenuSettings,
  currentPermissions,
  useAuthSessionVersion,
} from '@/lib/auth/session';
import {
  HOME_PATH,
  clearTabsStorage,
  deriveTabTitle,
  initialTabsState,
  loadTabs,
  nextPathAfterClose,
  saveTabs,
  tabsReducer,
  type TabsState,
} from '@/lib/tabs';
import { usePageBreadcrumb } from './page-breadcrumb';

// 多标签页（product/平台布局.md「多标签页」；design/平台布局.md §1.6）：
// 状态由 provider 持有并持久化到 sessionStorage；壳层负责两行顶栏，本文件只做标签栏与状态。

interface TabsContextValue {
  state: TabsState;
  /** 标签栏是否已就绪：会话恢复与标签状态校正完成前渲染骨架，避免闪烁临时标题 */
  ready: boolean;
  activate: (path: string) => void;
  close: (path: string) => void;
  reset: () => void;
}

const TabsContext = createContext<TabsContextValue | null>(null);

export function useTabs(): TabsContextValue {
  const value = useContext(TabsContext);
  if (!value) {
    throw new Error('useTabs 必须在 TabsProvider 内使用');
  }
  return value;
}

export function TabsProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const pathname = usePathname();
  const router = useRouter();
  const crumbs = usePageBreadcrumb()?.crumbs ?? [];
  const sessionVersion = useAuthSessionVersion();
  const homePath = useMemo(() => {
    void sessionVersion;
    return resolveHomePath(
      currentHomeMode(),
      currentHomeModuleKey(),
      currentPermissions(),
      currentExtensions(),
    );
  }, [sessionVersion]);
  // 首页标签标题（R-租户-005）：自定义名 > 模块显示名 >「首页」；会话恢复后随版本号重算。
  const homeTitle = useMemo(() => {
    void sessionVersion;
    return resolveHomeTitle(
      currentHomeTabTitle(),
      currentHomeMode(),
      currentHomeModuleKey(),
      currentPermissions(),
      currentExtensions(),
    );
  }, [sessionVersion]);
  const initialHomePath = useRef(homePath).current;
  const initialHomeTitle = useRef(homeTitle).current;
  const [state, dispatch] = useReducer(tabsReducer, undefined, () =>
    initialTabsState(initialHomePath, initialHomeTitle),
  );
  // 首帧只渲染初始态；restored 置真后才允许持久化，避免把初始态覆盖进会话存储
  const [restored, setRestored] = useState(false);
  // reset 后禁用持久化，避免「清空存储 → 状态回写 → 又把首页存回去」的竞态
  const persistDisabled = useRef(false);

  // 标题：菜单项名 + 面包屑各级标识（如「销售单 / SO-2026-001 / 编辑」），回退路径。
  // 菜单含租户扩展项（design/租户.md §6.5），会话恢复后按版本号重算。
  const navGroups = useMemo(() => {
    void sessionVersion;
    return visibleNavGroups(
      currentPermissions(),
      currentFeatures(),
      currentExtensions(),
      currentMenuSettings(),
    );
  }, [sessionVersion]);
  const menuTitle = useMemo(() => {
    const match = findNavByPath(pathname, navGroups);
    return match?.itemTitle || match?.groupLabel || '';
  }, [pathname, navGroups]);
  const title = useMemo(
    () =>
      pathname === homePath
        ? homeTitle
        : deriveTabTitle(menuTitle, crumbs.map((crumb) => crumb.title)),
    [homePath, homeTitle, menuTitle, crumbs, pathname],
  );

  // 就绪门控（design/平台布局.md §1.6）：整页刷新后会话只存内存，refresh 完成前菜单与首页都无法解析，
  // 此时不渲染标签栏，避免「首页 → 原始路径 → 最终标题」三段闪烁；置真后不再回退，正常导航不受影响。
  // 条件：会话已恢复、会话存储已还原、首页重定向与当前路径同步都已应用到 reducer 状态。
  const sessionReady = authSession.get() !== null;
  const expectedActivePath = pathname === HOME_PATH ? homePath : pathname;
  const [booted, setBooted] = useState(false);
  useEffect(() => {
    if (
      !booted &&
      sessionReady &&
      restored &&
      state.homePath === homePath &&
      state.activePath === expectedActivePath
    ) {
      setBooted(true);
    }
  }, [booted, sessionReady, restored, state.homePath, state.activePath, homePath, expectedActivePath]);

  // 刷新恢复：首帧用初始态渲染（避免服务端/客户端不一致），挂载后再用会话存储覆盖。
  // 同一次提交里 restore 与 restored 一起生效，之后才允许持久化，防止初始态回写覆盖已保存标签。
  useEffect(() => {
    const loaded = loadTabs();
    if (loaded) {
      dispatch({
        type: 'restore',
        tabs: loaded.tabs,
        activePath: loaded.activePath,
        homePath: initialHomePath,
        homeTitle: initialHomeTitle,
      });
    }
    setRestored(true);
  }, [initialHomePath, initialHomeTitle]);

  // 会话恢复后首页目标与标题可能变化（通用首页 ↔ 模块首页、运营改自定义名）：同一槽位重定向，不新增标签。
  useEffect(() => {
    dispatch({ type: 'set-home', path: homePath, title: homeTitle });
  }, [homePath, homeTitle]);

  // 路径或标题变化：激活或新增标签（浏览器前进后退、深链接同样生效）
  useEffect(() => {
    dispatch({ type: 'sync', path: pathname, title, now: Date.now() });
  }, [pathname, title]);

  useEffect(() => {
    if (restored && !persistDisabled.current) {
      saveTabs(state);
    }
  }, [state, restored]);

  const activate = useCallback(
    (path: string) => {
      if (path !== pathname) {
        router.push(path);
      }
    },
    [pathname, router],
  );

  const close = useCallback(
    (path: string) => {
      const target = nextPathAfterClose(state, path);
      dispatch({ type: 'close', path });
      if (target) {
        router.push(target);
      }
    },
    [state, router],
  );

  const reset = useCallback(() => {
    persistDisabled.current = true;
    clearTabsStorage();
    dispatch({ type: 'reset' });
  }, []);

  const value = useMemo(
    () => ({ state, ready: booted, activate, close, reset }),
    [state, booted, activate, close, reset],
  );
  return <TabsContext.Provider value={value}>{children}</TabsContext.Provider>;
}

export function TabBar(): React.ReactElement {
  const { state, ready, activate, close } = useTabs();
  const queryClient = useQueryClient();
  const activeRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  // 正在刷新的标签路径：按钮据此旋转并禁用，结束后恢复
  const [refreshingPath, setRefreshingPath] = useState<string | null>(null);

  // 是否可左右滚动（按钮只在溢出时出现，到边界禁用）
  const updateScrollState = useCallback((): void => {
    const el = scrollerRef.current;
    if (!el) {
      return;
    }
    const max = el.scrollWidth - el.clientWidth;
    setCanLeft(el.scrollLeft > 1);
    setCanRight(max > 1 && el.scrollLeft < max - 1);
  }, []);

  // 激活标签滚入可见区域：只调整标签栏自身滚动，避免连带滚动 document。
  useEffect(() => {
    const tab = activeRef.current;
    const container = scrollerRef.current;
    if (!tab || !container) {
      return;
    }
    const left = tab.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left < container.scrollLeft) {
      container.scrollLeft = left;
    } else if (right > container.scrollLeft + container.clientWidth) {
      container.scrollLeft = right - container.clientWidth;
    }
    updateScrollState();
  }, [ready, state.activePath, state.tabs.length, updateScrollState]);

  // 标签数量或容器尺寸变化后刷新按钮可用性；ready 切换时重新挂载滚动容器，需要重跑以免漏挂 ResizeObserver
  useEffect(() => {
    updateScrollState();
    const el = scrollerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => updateScrollState());
    observer.observe(el);
    return () => observer.disconnect();
  }, [ready, state.tabs.length, updateScrollState]);

  // 一次滚动约可视宽度的 80%，标签多时不必逐个点
  const scrollByPage = (direction: -1 | 1): void => {
    const el = scrollerRef.current;
    if (!el) {
      return;
    }
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' });
    window.setTimeout(updateScrollState, 320);
  };

  // 单标签刷新（product/平台布局.md「多标签页」· 单标签刷新）：
  // 当前标签只重新取数、不重建页面；非当前标签先切换再加载；通用首页刷新会话信息。
  const refresh = useCallback(
    async (path: string): Promise<void> => {
      if (refreshingPath) {
        return;
      }
      setRefreshingPath(path);
      // 最短 500ms，避免本地请求过快导致旋转反馈一闪而过
      const minDelay = new Promise<void>((resolve) => {
        window.setTimeout(resolve, 500);
      });
      try {
        if (path !== state.activePath) {
          activate(path);
        } else if (path === HOME_PATH) {
          await refreshSession();
        } else {
          await queryClient.refetchQueries({ type: 'active' });
        }
      } catch {
        // 请求错误由页面自身展示；这里只负责结束刷新态
      }
      await minDelay;
      setRefreshingPath((current) => (current === path ? null : current));
    },
    [activate, queryClient, refreshingPath, state.activePath],
  );

  const showArrows = canLeft || canRight;

  if (!ready) {
    // 与标签同高的占位骨架：保持顶栏高度稳定，恢复完成后一次性呈现最终标签
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1" aria-hidden="true">
        <Skeleton className="h-8 w-20 shrink-0" />
        <Skeleton className="h-8 w-28 shrink-0" />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      {showArrows ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="左移标签"
          title="左移标签"
          disabled={!canLeft}
          onClick={() => scrollByPage(-1)}
        >
          <ChevronLeftIcon className="size-4" />
        </Button>
      ) : null}
      <div
        ref={scrollerRef}
        role="tablist"
        aria-label="页面标签"
        onScroll={updateScrollState}
        className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
      {state.tabs.map((tab) => {
        const active = tab.path === state.activePath;
        const closable = tab.path !== state.homePath;
        const refreshing = refreshingPath === tab.path;
        return (
          <div
            key={tab.path}
            ref={active ? activeRef : undefined}
            className={cn(
              'group flex h-8 max-w-55 shrink-0 items-center rounded-md pl-2.5 pr-1 text-sm transition-colors',
              active
                ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
            )}
          >
            <button
              type="button"
              role="tab"
              aria-selected={active}
              title={tab.title}
              className="max-w-36 truncate text-left"
              onClick={() => activate(tab.path)}
            >
              {tab.title}
            </button>
            <button
              type="button"
              aria-label={`刷新 ${tab.title}`}
              title={`刷新 ${tab.title}`}
              aria-busy={refreshing}
              disabled={refreshing}
              className={cn(
                'ml-0.5 flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground/70 transition-colors hover:bg-foreground/10 hover:text-foreground disabled:cursor-default',
                active
                  ? 'text-sidebar-accent-foreground/70 opacity-100'
                  : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100',
              )}
              onClick={() => void refresh(tab.path)}
            >
              <RefreshCwIcon className={cn('size-3.5', refreshing && 'animate-spin')} />
            </button>
            {closable ? (
              <button
                type="button"
                aria-label={`关闭 ${tab.title}`}
                title={`关闭 ${tab.title}`}
                className={cn(
                  'ml-0.5 flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground/70 transition-colors hover:bg-foreground/10 hover:text-foreground',
                  active
                    ? 'text-sidebar-accent-foreground/70 opacity-100'
                    : 'opacity-0 group-hover:opacity-100',
                )}
                onClick={() => close(tab.path)}
              >
                <XIcon className="size-3.5" />
              </button>
            ) : null}
          </div>
        );
      })}
      </div>
      {showArrows ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="右移标签"
          title="右移标签"
          disabled={!canRight}
          onClick={() => scrollByPage(1)}
        >
          <ChevronRightIcon className="size-4" />
        </Button>
      ) : null}
    </div>
  );
}
