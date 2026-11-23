import {
  isFeatureCode,
  normalizeScopes,
  type FeatureCode,
  type RoleSummary,
  type Scope,
} from '@mcc/shared';

// 访问令牌的网页端存储（design/账号与权限.md §4、§7）：
// 只存内存、不落 localStorage 等任何持久存储——页面刷新即丢，
// 登录态由 httpOnly Cookie 里的刷新令牌经 refresh 接口静默恢复。
// 有效功能与权限随登录 / 刷新响应下发，用于菜单 feature ∩ permissions 裁剪；不在 JWT 中冗余。
let accessToken: string | null = null;
let features: FeatureCode[] | null = null;
let permissions: Scope[] | null = null;
let role: RoleSummary | null = null;
let mustChangePassword = false;

export interface AuthSessionPayload {
  features?: readonly string[];
  permissions?: readonly string[];
  role?: RoleSummary | null;
  mustChangePassword?: boolean;
}

const readPayload = (): { sub?: string; username?: string } | null => {
  if (!accessToken) {
    return null;
  }
  try {
    return JSON.parse(atob(accessToken.split('.')[1] ?? '')) as {
      sub?: string;
      username?: string;
    };
  } catch {
    return null;
  }
};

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
    if (payload.permissions) {
      permissions = normalizeScopes(payload.permissions);
    }
    if ('role' in payload) {
      role = payload.role ?? null;
    }
    if (payload.mustChangePassword !== undefined) {
      mustChangePassword = payload.mustChangePassword;
    }
  },
  features(): FeatureCode[] | null {
    return features;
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
  clear(): void {
    accessToken = null;
    features = null;
    permissions = null;
    role = null;
    mustChangePassword = false;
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
