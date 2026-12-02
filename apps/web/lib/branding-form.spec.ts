import { describe, expect, it } from 'vitest';
import { toForm, toPreviewModel, type BrandingForm } from './branding-form';

const baseForm: BrandingForm = {
  subdomain: '  meihao  ',
  displayName: '',
  logoPath: '',
  loginTitle: '',
  loginSubtitle: '',
  rightPanelMode: 'neutral',
  rightPanelImagePath: '',
  featureBullets: ' 第一条 \n\n  第二条\n第三条\n第四条',
  footerText: ' © 2026 ',
  supportPhone: ' 400-000-0000 ',
  supportEmail: ' help@example.com ',
  browserTitle: '',
  showJoinEntry: true,
  themePalette: 'ocean',
};

describe('品牌表单预览模型', () => {
  it('空显示名回退租户名称，标题与副标题按口径回退', () => {
    const model = toPreviewModel(baseForm, '梅好木业');
    expect(model.displayName).toBe('梅好木业');
    expect(model.loginTitle).toBe('登录');
    expect(model.loginSubtitle).toBe('梅好木业');
    expect(model.subdomain).toBe('meihao');
  });

  it('能力说明去空、去首尾空格并最多保留 3 条', () => {
    const model = toPreviewModel(baseForm, '梅好木业');
    expect(model.featureBullets).toEqual(['第一条', '第二条', '第三条']);
  });

  it('文本字段去空格，空路径转 null', () => {
    const model = toPreviewModel(baseForm, '梅好木业');
    expect(model.logoUrl).toBeNull();
    expect(model.rightPanelImageUrl).toBeNull();
    expect(model.footerText).toBe('© 2026');
    expect(model.supportEmail).toBe('help@example.com');
  });

  it('toForm 回填空值为空字符串', () => {
    const form = toForm({
      subdomain: null,
      displayName: '梅好木业',
      logoPath: null,
      loginTitle: '登录',
      loginSubtitle: '',
      rightPanelMode: 'neutral',
      rightPanelImagePath: null,
      featureBullets: ['第一条'],
      footerText: '',
      supportPhone: '',
      supportEmail: '',
      browserTitle: '',
      showJoinEntry: false,
      themePalette: 'forest',
    });
    expect(form.subdomain).toBe('');
    expect(form.logoPath).toBe('');
    expect(form.rightPanelImagePath).toBe('');
    expect(form.featureBullets).toBe('第一条');
  });
});
