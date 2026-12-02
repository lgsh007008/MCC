import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TENANT_THEME,
  TENANT_THEME_KEYS,
  TENANT_THEME_OPTIONS,
  normalizeTenantThemeKey,
  tenantThemeKeySchema,
} from './tenant-theme';

// 色板取值的唯一源：packages/tokens/src/tokens.css。
// 本测试遍历注册表（不写死数量），新增色板会自动纳入校验。
const tokensCss = readFileSync(
  new URL('../../tokens/src/tokens.css', import.meta.url),
  'utf8',
);

type PaletteTokens = {
  primary: string;
  hover: string;
  foreground: string;
  ring: string;
  link: string;
  sidebarAccent: string;
  sidebarAccentForeground: string;
};

function readPaletteBlocks(): Map<string, PaletteTokens> {
  const blocks = new Map<string, PaletteTokens>();
  const blockRe = /\[data-tenant-theme='([^']+)'\]\s*\{([^}]*)\}/g;
  for (const match of tokensCss.matchAll(blockRe)) {
    const [, key, body] = match;
    if (!key || !body) {
      continue;
    }
    const value = (name: string): string => {
      const found = new RegExp(`--${name}:\\s*([^;]+);`).exec(body);
      return (found?.[1] ?? '').trim();
    };
    blocks.set(key, {
      primary: value('mcc-color-primary'),
      hover: value('mcc-color-primary-hover'),
      foreground: value('mcc-color-primary-foreground'),
      ring: value('mcc-color-ring'),
      link: value('mcc-color-link'),
      sidebarAccent: value('mcc-color-sidebar-accent'),
      sidebarAccentForeground: value('mcc-color-sidebar-accent-foreground'),
    });
  }
  return blocks;
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const linear = channels.map((value) =>
    value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  const [r = 0, g = 0, b = 0] = linear;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe('tenant-theme 注册表', () => {
  it('默认色板在注册表内', () => {
    expect(TENANT_THEME_KEYS).toContain(DEFAULT_TENANT_THEME);
  });

  it('选项与 key 一一对应', () => {
    expect(TENANT_THEME_OPTIONS.map((item) => item.value)).toEqual([...TENANT_THEME_KEYS]);
    expect(TENANT_THEME_OPTIONS.every((item) => item.label.trim().length > 0)).toBe(true);
  });

  it('未知值与空值回退默认色板', () => {
    expect(normalizeTenantThemeKey('unknown')).toBe(DEFAULT_TENANT_THEME);
    expect(normalizeTenantThemeKey(null)).toBe(DEFAULT_TENANT_THEME);
    expect(normalizeTenantThemeKey(undefined)).toBe(DEFAULT_TENANT_THEME);
    for (const key of TENANT_THEME_KEYS) {
      expect(normalizeTenantThemeKey(key)).toBe(key);
    }
  });

  it('Zod 拒绝未知色板', () => {
    expect(tenantThemeKeySchema.safeParse('unknown').success).toBe(false);
    expect(tenantThemeKeySchema.safeParse('forest').success).toBe(true);
  });
});

describe('色板令牌与对比度', () => {
  const blocks = readPaletteBlocks();

  it('注册表每个 key 都有 CSS 块，且没有游离块', () => {
    expect([...blocks.keys()].sort()).toEqual([...TENANT_THEME_KEYS].sort());
  });

  it('每套色板都定义完整令牌组', () => {
    for (const key of TENANT_THEME_KEYS) {
      const palette = blocks.get(key);
      expect(palette, key).toBeDefined();
      for (const [name, value] of Object.entries(palette ?? {})) {
        expect(value, `${key}.${name}`).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    }
  });

  it('按钮前景（暖橙白字为例外）、链接、焦点环、侧栏选中态均达标', () => {
    // 暖橙主按钮白字为产品确认的例外（#ff7a1a 对白约 2.61:1，低于 AA）；
    // 其余色板仍要求 ≥4.5，避免新增色板悄悄降标。
    const whiteForegroundExceptions = new Set(['orange']);
    for (const key of TENANT_THEME_KEYS) {
      const palette = blocks.get(key);
      if (!palette) {
        continue;
      }
      const minButtonContrast = whiteForegroundExceptions.has(key) ? 2.5 : 4.5;
      expect(
        contrast(palette.foreground, palette.primary),
        `${key} 按钮前景`,
      ).toBeGreaterThanOrEqual(minButtonContrast);
      if (whiteForegroundExceptions.has(key)) {
        expect(palette.foreground.toLowerCase(), `${key} 主按钮白字`).toBe('#ffffff');
      }
      expect(contrast(palette.link, '#ffffff'), `${key} 链接`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(palette.ring, '#ffffff'), `${key} 焦点环`).toBeGreaterThanOrEqual(3);
      expect(palette.hover.toLowerCase()).not.toBe(palette.primary.toLowerCase());
      expect(
        contrast(palette.sidebarAccentForeground, palette.sidebarAccent),
        `${key} 侧栏选中态`,
      ).toBeGreaterThanOrEqual(4.5);
      // 选中底比侧栏基线（#f7f7f7）略深，避免“看起来没选中”
      expect(contrast(palette.sidebarAccent, '#f7f7f7'), `${key} 侧栏选中底可见度`).toBeGreaterThan(
        1.05,
      );
    }
  });
});
