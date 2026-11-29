import { describe, expect, it } from 'vitest';
import {
  buildExpakGeometry,
  deriveExpakOuter,
  deriveExpakParts,
  EXPAK_DEFAULT_PARAMS,
  resolveExpakInner,
  validateExpakStructure,
} from './expak';
import type { PalletComponentInput } from './pallet/schemas';

const toComponents = (): PalletComponentInput[] =>
  deriveExpakParts(EXPAK_DEFAULT_PARAMS).map((part) => ({
    role: part.role as PalletComponentInput['role'],
    name: part.name,
    materialCode: part.materialCode,
    orientation: part.orientation,
    lengthMm: part.lengthMm,
    widthMm: part.widthMm,
    heightMm: part.heightMm,
    quantity: part.quantity,
    wastePct: part.wastePct,
    processCost: part.processCost,
    priceOverride: part.priceOverride,
  }));

describe('ExPak 箱族派生与几何（R-024）', () => {
  it('外尺寸按端板 / 侧板 / 盖板 / 底板派生', () => {
    const outer = deriveExpakOuter(EXPAK_DEFAULT_PARAMS);
    expect(outer).toEqual({ lengthMm: 1224, widthMm: 824, heightMm: 924 });
  });

  it('产品净尺寸口径先推导内尺寸', () => {
    const inner = resolveExpakInner({
      ...EXPAK_DEFAULT_PARAMS,
      sizeBasis: 'product',
      productLengthMm: 1160,
      productWidthMm: 760,
      productHeightMm: 860,
      clearanceMm: 20,
      bottomBufferMm: 30,
    });
    expect(inner).toEqual({ innerLengthMm: 1200, innerWidthMm: 800, innerHeightMm: 910 });
    expect(deriveExpakOuter({ ...EXPAK_DEFAULT_PARAMS, sizeBasis: 'product', productLengthMm: 1160, productWidthMm: 760, productHeightMm: 860, clearanceMm: 20, bottomBufferMm: 30 }).heightMm).toBe(934);
  });

  it('派生六面板与钢带，自动带宽按最大外形取 42', () => {
    const parts = deriveExpakParts(EXPAK_DEFAULT_PARAMS);
    expect(parts.filter((part) => part.role === 'panel')).toHaveLength(2);
    expect(parts.find((part) => part.name === '侧板')?.quantity).toBe(2);
    expect(parts.find((part) => part.name === '端板')?.quantity).toBe(2);
    expect(parts.find((part) => part.name === '盖板')?.lengthMm).toBe(1224);
    expect(parts.find((part) => part.name === '底板')?.widthMm).toBe(824);
    expect(parts.find((part) => part.role === 'steelStrap')?.lengthMm).toBe(42);
    expect(parts.find((part) => part.role === 'steelStrap')?.quantity).toBe(4);
  });

  it('几何按底板 → 侧端板 → 盖板叠放，钢带环绕', () => {
    const components = toComponents();
    const geometry = buildExpakGeometry(
      {
        outerLengthMm: 1224,
        outerWidthMm: 824,
        innerHeightMm: 900,
        lidThicknessMm: 12,
        baseThicknessMm: 12,
        sideThicknessMm: 12,
        endThicknessMm: 12,
      },
      components,
    );
    expect(geometry.H).toBe(924);
    const base = geometry.pieces.find((piece) => piece.role === 'bottomDeck');
    expect(base).toMatchObject({ z: 0, h: 12 });
    const panel = geometry.pieces.find((piece) => piece.role === 'panel');
    expect(panel).toMatchObject({ z: 12, h: 900 });
    const lid = geometry.pieces.find((piece) => piece.role === 'topDeck');
    expect(lid).toMatchObject({ z: 912, h: 12 });
    expect(geometry.pieces.filter((piece) => piece.role === 'steelStrap').length).toBeGreaterThan(0);
  });

  it('校验缺少盖板 / 底板或侧端板不足时报错', () => {
    const components = toComponents();
    expect(validateExpakStructure(components).filter((issue) => issue.level === 'error')).toHaveLength(0);
    const noLid = components.filter((part) => part.role !== 'topDeck');
    expect(validateExpakStructure(noLid).some((issue) => issue.message.includes('盖板'))).toBe(true);
  });

  it('PS 套筒变体沿用 P 的外尺寸口径', () => {
    const outer = deriveExpakOuter({ ...EXPAK_DEFAULT_PARAMS, boxType: 'ps' });
    expect(outer).toEqual({ lengthMm: 1224, widthMm: 824, heightMm: 924 });
  });

  it('L 轻载箱三向板厚各管一维，生成顶板 / 底板 / 侧板 / 端盖', () => {
    const params = {
      ...EXPAK_DEFAULT_PARAMS,
      boxType: 'l' as const,
      lidThicknessMm: 20,
      sideThicknessMm: 15,
      endThicknessMm: 10,
    };
    const outer = deriveExpakOuter(params);
    expect(outer).toEqual({ lengthMm: 1240, widthMm: 820, heightMm: 930 });
    const parts = deriveExpakParts(params);
    expect(parts.find((part) => part.name === '顶板')?.heightMm).toBe(15);
    expect(parts.find((part) => part.name === '侧板')?.heightMm).toBe(930);
    expect(parts.find((part) => part.name === '端盖')?.quantity).toBe(2);
    const components = parts.map((part) => ({
      role: part.role as PalletComponentInput['role'],
      name: part.name,
      materialCode: part.materialCode,
      orientation: part.orientation,
      lengthMm: part.lengthMm,
      widthMm: part.widthMm,
      heightMm: part.heightMm,
      quantity: part.quantity,
      wastePct: part.wastePct,
      processCost: part.processCost,
      priceOverride: part.priceOverride,
    }));
    const geometry = buildExpakGeometry(
      {
        boxType: 'l',
        outerLengthMm: outer.lengthMm,
        outerWidthMm: outer.widthMm,
        innerHeightMm: 900,
        lidThicknessMm: 20,
        baseThicknessMm: 12,
        sideThicknessMm: 15,
        endThicknessMm: 10,
      },
      components,
    );
    expect(geometry.H).toBe(930);
    expect(geometry.pieces.filter((piece) => piece.role === 'endDeck')).toHaveLength(2);
    expect(geometry.pieces.find((piece) => piece.role === 'topDeck')?.h).toBe(15);
  });
});
