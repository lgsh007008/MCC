import { describe, expect, it } from 'vitest';
import {
  buildExpakGeometry,
  deriveExpakOuter,
  deriveExpakParts,
  EXPAK_DEFAULT_PARAMS,
  expakBoxTypeOf,
  expakDefaultFeatures,
  resolveExpakInner,
  validateExpakStructure,
} from './expak';
import type { PalletComponentInput } from './pallet/schemas';

const componentsOf = (params: Parameters<typeof deriveExpakParts>[0]): PalletComponentInput[] =>
  deriveExpakParts(params).map((part) => ({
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

const toComponents = (): PalletComponentInput[] => componentsOf(EXPAK_DEFAULT_PARAMS);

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

  it('模板编码映射箱型，默认增强按箱型区分', () => {
    expect(expakBoxTypeOf('expak-p')).toBe('p');
    expect(expakBoxTypeOf('expak-s')).toBe('s');
    expect(expakBoxTypeOf('expak-ps')).toBe('ps');
    expect(expakBoxTypeOf('expak-l')).toBe('l');
    expect(expakBoxTypeOf('expak-unknown')).toBe('p');

    expect(expakDefaultFeatures('p')).toEqual({ tongueGroove: true, foldSteelEdge: true });
    expect(expakDefaultFeatures('s')).toEqual({ tongueGroove: true, foldSteelEdge: false });
    expect(expakDefaultFeatures('ps')).toEqual({ tongueGroove: true, foldSteelEdge: true });
    expect(expakDefaultFeatures('l')).toEqual({ tongueGroove: false, foldSteelEdge: false });
  });

  it('缺省 / 非法尺寸与板厚回退默认值', () => {
    expect(resolveExpakInner({ innerLengthMm: 0, innerWidthMm: -1, innerHeightMm: Number.NaN })).toEqual({
      innerLengthMm: 1200,
      innerWidthMm: 800,
      innerHeightMm: 900,
    });
    expect(
      resolveExpakInner({
        innerLengthMm: 1,
        innerWidthMm: 1,
        innerHeightMm: 1,
        sizeBasis: 'product',
      }),
    ).toEqual({ innerLengthMm: 1200, innerWidthMm: 800, innerHeightMm: 900 });
    expect(deriveExpakOuter({ innerLengthMm: 1200, innerWidthMm: 800, innerHeightMm: 900 })).toEqual({
      lengthMm: 1224,
      widthMm: 824,
      heightMm: 924,
    });
  });

  it('纵横钢带拆组、数量上下限与 0 道不配钢带', () => {
    const both = deriveExpakParts({
      ...EXPAK_DEFAULT_PARAMS,
      steelStrapCount: 5,
      strapDirection: 'both',
    });
    expect(
      both
        .filter((part) => part.role === 'steelStrap')
        .map((part) => [part.name, part.quantity]),
    ).toEqual([
      ['钢带（横向）', 3],
      ['钢带（纵向）', 2],
    ]);

    const clamped = deriveExpakParts({ ...EXPAK_DEFAULT_PARAMS, steelStrapCount: 9 });
    expect(clamped.find((part) => part.role === 'steelStrap')?.quantity).toBe(6);

    const none = deriveExpakParts({ ...EXPAK_DEFAULT_PARAMS, steelStrapCount: 0 });
    expect(none.some((part) => part.role === 'steelStrap')).toBe(false);
  });

  it('校验覆盖空构件、零尺寸、数量与侧端板不足', () => {
    expect(validateExpakStructure([])).toHaveLength(1);

    const base = toComponents();
    const unnamed = { ...base[0]!, name: '', lengthMm: 0, quantity: 0 };
    const issues = validateExpakStructure([unnamed]);
    expect(issues.some((issue) => issue.message.includes('未命名构件存在零尺寸'))).toBe(true);
    expect(issues.some((issue) => issue.message.includes('未命名构件数量必须大于 0'))).toBe(true);

    const noBottom = base.filter((part) => part.role !== 'bottomDeck');
    expect(validateExpakStructure(noBottom).some((issue) => issue.message.includes('缺少底板'))).toBe(
      true,
    );

    const decksOnly = base.filter(
      (part) => part.role === 'topDeck' || part.role === 'bottomDeck',
    );
    expect(
      validateExpakStructure(decksOnly).some((issue) => issue.message.includes('至少需要 4 块')),
    ).toBe(true);
  });

  it('几何覆盖纵向钢带、单道钢带与自定义构件兜底', () => {
    const bothComponents = componentsOf({
      ...EXPAK_DEFAULT_PARAMS,
      steelStrapCount: 5,
      strapDirection: 'both',
    });
    bothComponents.push(
      {
        role: 'panel',
        name: '侧板',
        materialCode: 'plywood',
        orientation: 'y',
        lengthMm: 1200,
        widthMm: 12,
        heightMm: 900,
        quantity: 1,
        wastePct: 0.08,
        processCost: 0,
        priceOverride: 0,
      },
      {
        role: 'runner',
        name: '滑木',
        materialCode: 'lumber',
        orientation: 'x',
        lengthMm: 1200,
        widthMm: 90,
        heightMm: 90,
        quantity: 1,
        wastePct: 0.05,
        processCost: 0,
        priceOverride: 0,
      },
    );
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
      bothComponents,
    );
    expect(geometry.pieces.some((piece) => piece.label.includes('钢带（纵向）'))).toBe(true);
    expect(geometry.pieces.some((piece) => piece.role === 'runner')).toBe(true);

    const singleComponents = componentsOf({
      ...EXPAK_DEFAULT_PARAMS,
      steelStrapCount: 1,
    });
    const single = buildExpakGeometry(
      {
        outerLengthMm: 1224,
        outerWidthMm: 824,
        innerHeightMm: 900,
        lidThicknessMm: 12,
        baseThicknessMm: 12,
        sideThicknessMm: 12,
        endThicknessMm: 12,
      },
      singleComponents,
    );
    expect(single.pieces.some((piece) => piece.label === '钢带 前竖带')).toBe(true);
  });
});
