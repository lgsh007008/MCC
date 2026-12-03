import { useSyncExternalStore } from 'react';
import {
  isFeatureCode,
  normalizeScopes,
  type FeatureCode,
  type MenuSettings,
  type RoleSummary,
  type Scope,
  type TenantExtensionSummary,
} from '@mcc/shared';

// 访问令牌的网页端存储（design/账号与权限.md §4、§7）：
// 只存内存、不落 localStorage 等任何持久存储——页面刷新即丢，
// 登录态由 httpOnly Cookie 里的刷新令牌经 refresh 接口静默恢复。
// 有效功能与权限随登录 / 刷新响应下发，用于菜单 feature ∩ permissions 裁剪；不在 JWT 中冗余。
let accessToken: string | null = null;
let features: FeatureCode[] | null = null;
let extensions: TenantExtensionSummary[] | null = null;
let menuSettings: MenuSettings | null = null;
let permissions: Scope[] | null = null;
let role: RoleSummary | null = null;
let mustChangePassword = false;
// 租户首页模式（R-平台布局-005 / R-租户-005）：登录 / 刷新时下发。
let homeMode: 'generic' | 'module' = 'generic';
let homeModuleKey: string | null = null;
// 首页标签自定义名（R-租户-005）：空串表示自动——模块显示名 /「首页」。
let homeTabTitle = '';

// 会话变更订阅（design/平台布局.md §1.3）：菜单与标签标题依赖登录 / 刷新后下发的权限、
// 功能与扩展清单；用版本号让壳层之外的组件（如 TabsProvider）也能在会话恢复后重算。
let sessionVersion = 0;
const sessionListeners = new Set<() => void>();
const emitSessionChange = (): void => {
  sessionVersion += 1;
  for (const listener of sessionListeners) {
    listener();
  }
};

export function subscribeAuthSession(listener: () => void): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

export function currentSessionVersion(): number {
  return sessionVersion;
}

export function useAuthSessionVersion(): number {
  return useSyncExternalStore(subscribeAuthSession, currentSessionVersion, () => 0);
}

export interface AuthSessionPayload {
  features?: readonly string[];
  extensions?: readonly TenantExtensionSummary[];
  menuSettings?: MenuSettings;
  permissions?: readonly string[];
  role?: RoleSummary | null;
  mustChangePassword?: boolean;
  homeMode?: 'generic' | 'module';
  homeModuleKey?: string | null;
  homeTabTitle?: string;
}

// JWT 载荷是 base64url 编码的 UTF-8 JSON。atob 返回的是按字节展开的二进制字符串，
// 直接 JSON.parse 会把中文字节当成单字节字符（如「李家乐」变成乱码）；
// 必须先还原字节，再按 UTF-8 解码。
export function decodeJwtPayload(token: string): { sub?: string; username?: string } | null {
  const part = token.split('.')[1];
  if (!part) {
    return null;
  }
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as {
      sub?: string;
      username?: string;
    };
  } catch {
    return null;
  }
}

const readPayload = (): { sub?: string; username?: string } | null =>
  accessToken ? decodeJwtPayload(accessToken) : null;

const toFeatures = (values: readonly string[]): FeatureCode[] =>
  values.filter(isFeatureCode);

export const authSession = {
  get(): string | null {
    return accessToken;
  },
  set(token: string, payload: AuthSessionPayload = {}): void {
    accessToken = token;
    if (payload.features) {
      features = toFeatures(payload.features);
    }
    if (payload.extensions) {
      extensions = [...payload.extensions];
    }
    if (payload.menuSettings) {
      menuSettings = payload.menuSettings;
    }
    if (payload.permissions) {
      permissions = normalizeScopes(payload.permissions);
    }
    if ('role' in payload) {
      role = payload.role ?? null;
    }
    if (payload.mustChangePassword !== undefined) {
      mustChangePassword = payload.mustChangePassword;
    }
    if (payload.homeMode !== undefined) {
      homeMode = payload.homeMode;
    }
    if (payload.homeModuleKey !== undefined) {
      homeModuleKey = payload.homeModuleKey;
    }
    if (payload.homeTabTitle !== undefined) {
      homeTabTitle = payload.homeTabTitle;
    }
    emitSessionChange();
  },
  features(): FeatureCode[] | null {
    return features;
  },
  extensions(): TenantExtensionSummary[] | null {
    return extensions;
  },
  menuSettings(): MenuSettings | null {
    return menuSettings;
  },
  permissions(): Scope[] | null {
    return permissions;
  },
  role(): RoleSummary | null {
    return role;
  },
  mustChangePassword(): boolean {
    return mustChangePassword;
  },
  homeMode(): 'generic' | 'module' {
    return homeMode;
  },
  homeModuleKey(): string | null {
    return homeModuleKey;
  },
  homeTabTitle(): string {
    return homeTabTitle;
  },
  clear(): void {
    accessToken = null;
    features = null;
    extensions = null;
    menuSettings = null;
    permissions = null;
    role = null;
    mustChangePassword = false;
    homeMode = 'generic';
    homeModuleKey = null;
    homeTabTitle = '';
    emitSessionChange();
  },
};

// 从访问令牌载荷读取当前登录用户名（JWT 载荷含 username）；
// 令牌仅存内存，页面刷新后经 refresh 静默恢复。
export function currentUsername(): string | null {
  return readPayload()?.username ?? null;
}

// 当前登录账号 id（JWT sub）：账号管理页用它禁用「改角色 / 停用自己」
export function currentUserId(): string | null {
  return readPayload()?.sub ?? null;
}

// 当前角色元数据（由登录 / 刷新响应下发；只用于展示与入口裁剪）
export function currentRole(): RoleSummary | null {
  return role;
}

// 当前角色有效权限（null 表示尚未从登录 / 刷新响应取得；调用方此时不做权限裁剪）
export function currentPermissions(): Scope[] | null {
  return permissions;
}

// 当前租户有效功能（design/账号与权限.md §7：菜单按 feature ∩ permissions 裁剪）。
export function currentFeatures(): FeatureCode[] | null {
  return features;
}

// 当前租户启用的扩展（design/租户.md §6.5）：菜单按扩展定义追加。
export function currentExtensions(): TenantExtensionSummary[] | null {
  return extensions;
}

// 当前租户菜单设置覆盖（design/平台布局.md §1.3）：与共享菜单目录合并。
export function currentMenuSettings(): MenuSettings | null {
  return menuSettings;
}

// 租户首页模式（R-平台布局-005 / R-租户-005）。
export function currentHomeMode(): 'generic' | 'module' {
  return homeMode;
}

export function currentHomeModuleKey(): string | null {
  return homeModuleKey;
}

// 首页标签自定义名（R-租户-005）；空串表示自动。
export function currentHomeTabTitle(): string {
  return homeTabTitle;
}
