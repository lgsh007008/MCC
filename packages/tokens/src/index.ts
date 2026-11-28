// 设计令牌的类型化出口：供需要以 TS 常量引用令牌的代码使用（如小程序端）。
// 真正的取值源在 tokens.css 的 CSS 变量，二者保持一致。
export const tokens = {
  color: {
    bg: '#ffffff',
    fg: '#1a1a1a',
    primary: '#16653c',
    primaryHover: '#0f4f2e',
    border: '#e5e7eb',
    landingSurface: '#fbfaf7',
    landingSection: '#f7f5f0',
    landingCard: '#ffffff',
    landingLine: '#e9e5dd',
    landingCanvas: '#f2f2f0',
    landingCanvasLine: '#e2e2de',
  },
  fontSizeBase: 15,
  spaceUnit: 4,
  radiusBase: 8,
  radiusLandingNav: 16,
  radiusLandingCard: 12,
  containerLandingNav: 1080,
  textLandingBrand: 15,
  textLandingNav: 13,
  textLandingSub: 10,
  textLandingMeta: 11,
  touchTarget: 44,
} as const;

export type Tokens = typeof tokens;
