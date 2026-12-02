import type { BrandingForm } from './branding-form';

// 品牌预览草稿（design/租户.md §6.7 / §7）：
// 编辑页把未保存的表单写入浏览器本地，新标签页的只读预览读取后展示。
// 用 localStorage 而不是 sessionStorage：新标签页不保证继承会话存储；
// 草稿只含品牌文案与图片路径，不含密钥，30 分钟过期并在保存后清除。

export const BRANDING_PREVIEW_DRAFT_VERSION = 1;
export const BRANDING_PREVIEW_DRAFT_TTL_MS = 30 * 60 * 1000;

export interface BrandingPreviewDraft {
  version: number;
  tenantId: string;
  tenantName: string;
  savedAt: number;
  form: BrandingForm;
}

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultStorage(): DraftStorage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function brandingPreviewDraftKey(tenantId: string): string {
  return `mcc:branding-preview:${tenantId}`;
}

function isBrandingPreviewDraft(
  value: unknown,
  tenantId: string,
): value is BrandingPreviewDraft {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const draft = value as Partial<BrandingPreviewDraft>;
  return (
    draft.version === BRANDING_PREVIEW_DRAFT_VERSION &&
    draft.tenantId === tenantId &&
    typeof draft.savedAt === 'number' &&
    typeof draft.tenantName === 'string' &&
    typeof draft.form === 'object' &&
    draft.form !== null &&
    typeof draft.form.themePalette === 'string'
  );
}

export function saveBrandingPreviewDraft(
  tenantId: string,
  tenantName: string,
  form: BrandingForm,
  storage: DraftStorage | null = defaultStorage(),
  now = Date.now(),
): boolean {
  if (!storage) {
    return false;
  }
  const draft: BrandingPreviewDraft = {
    version: BRANDING_PREVIEW_DRAFT_VERSION,
    tenantId,
    tenantName,
    savedAt: now,
    form,
  };
  try {
    storage.setItem(brandingPreviewDraftKey(tenantId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function readBrandingPreviewDraft(
  tenantId: string,
  storage: DraftStorage | null = defaultStorage(),
  now = Date.now(),
): BrandingPreviewDraft | null {
  if (!storage) {
    return null;
  }
  const key = brandingPreviewDraftKey(tenantId);
  let raw: string | null = null;
  try {
    raw = storage.getItem(key);
  } catch {
    return null;
  }
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isBrandingPreviewDraft(parsed, tenantId)) {
      storage.removeItem(key);
      return null;
    }
    if (now - parsed.savedAt > BRANDING_PREVIEW_DRAFT_TTL_MS) {
      storage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    storage.removeItem(key);
    return null;
  }
}

export function clearBrandingPreviewDraft(
  tenantId: string,
  storage: DraftStorage | null = defaultStorage(),
): void {
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(brandingPreviewDraftKey(tenantId));
  } catch {
    // 本地存储不可用时忽略：草稿会按 TTL 自然失效。
  }
}
