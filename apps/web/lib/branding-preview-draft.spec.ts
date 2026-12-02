import { describe, expect, it } from 'vitest';
import type { BrandingForm } from './branding-form';
import {
  BRANDING_PREVIEW_DRAFT_TTL_MS,
  brandingPreviewDraftKey,
  clearBrandingPreviewDraft,
  readBrandingPreviewDraft,
  saveBrandingPreviewDraft,
} from './branding-preview-draft';

const form: BrandingForm = {
  subdomain: 'meihao',
  displayName: '梅好木业',
  logoPath: '/uploads/logo.png',
  loginTitle: '欢迎登录',
  loginSubtitle: '梅好木业',
  rightPanelMode: 'neutral',
  rightPanelImagePath: '',
  featureBullets: '第一条',
  footerText: '',
  supportPhone: '',
  supportEmail: '',
  browserTitle: '',
  showJoinEntry: false,
  themePalette: 'ocean',
};

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('品牌预览草稿', () => {
  it('写入后可读回同一份表单', () => {
    const storage = memoryStorage();
    expect(saveBrandingPreviewDraft('tn-1', '梅好木业', form, storage, 1000)).toBe(true);
    const draft = readBrandingPreviewDraft('tn-1', storage, 1000);
    expect(draft?.tenantName).toBe('梅好木业');
    expect(draft?.form).toEqual(form);
  });

  it('不同租户互不串草稿', () => {
    const storage = memoryStorage();
    saveBrandingPreviewDraft('tn-1', '甲', form, storage, 1000);
    expect(readBrandingPreviewDraft('tn-2', storage, 1000)).toBeNull();
  });

  it('超过 TTL 后失效并清除', () => {
    const storage = memoryStorage();
    saveBrandingPreviewDraft('tn-1', '甲', form, storage, 1000);
    const expiredAt = 1000 + BRANDING_PREVIEW_DRAFT_TTL_MS + 1;
    expect(readBrandingPreviewDraft('tn-1', storage, expiredAt)).toBeNull();
    expect(storage.getItem(brandingPreviewDraftKey('tn-1'))).toBeNull();
  });

  it('损坏 JSON 或版本不符时返回 null 并清除', () => {
    const storage = memoryStorage();
    storage.setItem(brandingPreviewDraftKey('tn-1'), '{broken');
    expect(readBrandingPreviewDraft('tn-1', storage, 1000)).toBeNull();
    expect(storage.getItem(brandingPreviewDraftKey('tn-1'))).toBeNull();

    storage.setItem(
      brandingPreviewDraftKey('tn-1'),
      JSON.stringify({ version: 99, tenantId: 'tn-1', savedAt: 1000, tenantName: '甲', form }),
    );
    expect(readBrandingPreviewDraft('tn-1', storage, 1000)).toBeNull();
  });

  it('清除后为空；存储不可用时安全返回', () => {
    const storage = memoryStorage();
    saveBrandingPreviewDraft('tn-1', '甲', form, storage, 1000);
    clearBrandingPreviewDraft('tn-1', storage);
    expect(readBrandingPreviewDraft('tn-1', storage, 1000)).toBeNull();
    expect(saveBrandingPreviewDraft('tn-1', '甲', form, null)).toBe(false);
    expect(readBrandingPreviewDraft('tn-1', null)).toBeNull();
  });
});
