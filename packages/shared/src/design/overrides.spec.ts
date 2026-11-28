import { describe, expect, it } from 'vitest';

import type { PalletComponentInput } from './pallet/schemas';
import { comparePartSource, describePartSource, resolvePartSources } from './overrides';

const part = (overrides: Partial<PalletComponentInput> = {}): PalletComponentInput => ({
  role: 'block',
  name: '墩块',
  materialCode: 'pine',
  orientation: 'x',
  lengthMm: 100,
  widthMm: 100,
  heightMm: 100,
  quantity: 1,
  wastePct: 0.08,
  processCost: 0,
  priceOverride: 0,
  ...overrides,
});

describe('describePartSource', () => {
  it('按来源与原因输出文案', () => {
    expect(describePartSource()).toEqual({ sourceText: '—', basisText: '—' });
    expect(
      describePartSource({ source: 'auto', changedFields: [], reason: 'derived' }),
    ).toEqual({ sourceText: '自动', basisText: '由参数派生' });
    expect(
      describePartSource({ source: 'manual', changedFields: [], reason: 'config' }),
    ).toEqual({ sourceText: '手动', basisText: '手动铺板配置' });
    expect(
      describePartSource({ source: 'manual', changedFields: [], reason: 'unmatched' }),
    ).toEqual({ sourceText: '手动', basisText: '无匹配派生行' });
    expect(
      describePartSource({
        source: 'manual',
        changedFields: ['name', 'quantity'],
        reason: 'diff',
      }),
    ).toEqual({ sourceText: '手动', basisText: '覆盖：名称、数量' });
    expect(
      describePartSource({ source: 'manual', changedFields: [], reason: 'diff' }),
    ).toEqual({ sourceText: '手动', basisText: '手动覆盖' });
  });
});

describe('comparePartSource', () => {
  it('无匹配派生行标记为 unmatched', () => {
    expect(comparePartSource(undefined, part())).toEqual({
      source: 'manual',
      changedFields: [],
      reason: 'unmatched',
    });
  });

  it('字段一致标记为自动，有差异标记为手动', () => {
    expect(comparePartSource(part(), part())).toEqual({
      source: 'auto',
      changedFields: [],
      reason: 'derived',
    });
    expect(comparePartSource(part(), part({ name: '自定义墩块' }))).toEqual({
      source: 'manual',
      changedFields: ['name'],
      reason: 'diff',
    });
  });
});

describe('resolvePartSources', () => {
  it('手动铺板角色即使无差异也标记为配置原因', () => {
    const actual = part();
    expect(resolvePartSources([actual], [actual], ['block'])).toEqual([
      { source: 'manual', changedFields: [], reason: 'config' },
    ]);
  });
});
