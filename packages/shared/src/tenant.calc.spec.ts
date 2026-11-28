import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  BASE_FEATURES,
  FEATURE_CODES,
  SELLABLE_FEATURES,
  diffFeatures,
  isOverQuota,
  normalizeOverrides,
  resolveEffectiveFeatures,
} from './tenant.calc';

describe('resolveEffectiveFeatures', () => {
  it('基础功能永远启用，套餐为空也不例外', () => {
    expect(resolveEffectiveFeatures([])).toEqual([...BASE_FEATURES]);
  });

  // 可售功能清单已清空（ADR-017）：业务模块由租户扩展启用，功能只保留基础功能。
  it('套餐里的业务功能标识被忽略', () => {
    expect(resolveEffectiveFeatures(['finance', 'order'])).toEqual([...BASE_FEATURES]);
  });

  it('租户覆盖只作用于可售功能（当前为空，全部忽略）', () => {
    const effective = resolveEffectiveFeatures(
      ['order', 'finance'],
      [
        { featureCode: 'production', enabled: true },
        { featureCode: 'finance', enabled: false },
      ],
    );
    expect(effective).toEqual([...BASE_FEATURES]);
  });

  it('基础功能不能被覆盖关闭', () => {
    const effective = resolveEffectiveFeatures(
      [],
      [{ featureCode: 'account', enabled: false }],
    );
    expect(effective).toEqual([...BASE_FEATURES]);
  });

  it('未知功能标识被忽略', () => {
    const effective = resolveEffectiveFeatures(
      ['unknown', 'order'],
      [{ featureCode: 'also-unknown', enabled: true }],
    );
    expect(effective).toEqual([...BASE_FEATURES]);
  });
});

describe('normalizeOverrides', () => {
  it('可售清单为空：业务功能覆盖项全部丢弃', () => {
    expect(
      normalizeOverrides(
        ['order', 'finance'],
        [
          { featureCode: 'order', enabled: true },
          { featureCode: 'finance', enabled: false },
          { featureCode: 'production', enabled: false },
        ],
      ),
    ).toEqual([]);
  });

  it('同一功能多次覆盖仍按可售清单过滤（当前为空）', () => {
    expect(
      normalizeOverrides(
        [],
        [
          { featureCode: 'order', enabled: true },
          { featureCode: 'order', enabled: false },
        ],
      ),
    ).toEqual([]);
  });

  it('忽略基础功能与未知功能', () => {
    expect(
      normalizeOverrides(
        [],
        [
          { featureCode: 'account', enabled: false },
          { featureCode: 'unknown', enabled: true },
        ],
      ),
    ).toEqual([]);
  });
});

describe('isOverQuota', () => {
  it('账号数超过额度才算超额', () => {
    expect(isOverQuota(20, 20)).toBe(false);
    expect(isOverQuota(21, 20)).toBe(true);
  });
});

describe('diffFeatures', () => {
  it('可售清单为空：业务功能差异不进入结果', () => {
    expect(diffFeatures([...BASE_FEATURES, 'order'], [...BASE_FEATURES, 'finance'])).toEqual({
      added: [],
      removed: [],
    });
  });
});

// 可售清单当前为空（ADR-017），相关分支处于休眠状态；这里临时扩充清单，
// 覆盖「将来重新引入可售功能」时的计算逻辑，避免覆盖率门槛因休眠代码失败。
describe('可售功能休眠分支（临时扩充清单）', () => {
  const featureCodes = FEATURE_CODES as unknown as string[];
  const sellable = SELLABLE_FEATURES as unknown as string[];

  beforeEach(() => {
    if (!featureCodes.includes('order')) featureCodes.push('order');
    if (!sellable.includes('order')) sellable.push('order');
  });

  afterEach(() => {
    for (let i = featureCodes.length - 1; i >= 0; i -= 1) {
      if (!(BASE_FEATURES as readonly string[]).includes(featureCodes[i]!)) {
        featureCodes.splice(i, 1);
      }
    }
    sellable.length = 0;
  });

  it('套餐与覆盖项按可售清单生效', () => {
    expect(resolveEffectiveFeatures(['order']) as string[]).toEqual([...BASE_FEATURES, 'order']);
    expect(
      resolveEffectiveFeatures([], [{ featureCode: 'order', enabled: true }]) as string[],
    ).toEqual([...BASE_FEATURES, 'order']);
    expect(
      resolveEffectiveFeatures(['order'], [{ featureCode: 'order', enabled: false }]) as string[],
    ).toEqual([...BASE_FEATURES]);
  });

  it('覆盖项只保留与套餐不同的部分', () => {
    expect(normalizeOverrides([], [{ featureCode: 'order', enabled: true }])).toEqual([
      { featureCode: 'order', enabled: true },
    ]);
    expect(normalizeOverrides(['order'], [{ featureCode: 'order', enabled: true }])).toEqual([]);
    expect(normalizeOverrides(['order'], [{ featureCode: 'order', enabled: false }])).toEqual([
      { featureCode: 'order', enabled: false },
    ]);
    expect(normalizeOverrides([], [{ featureCode: 'order', enabled: false }])).toEqual([]);
  });

  it('功能差异能识别新增与移除', () => {
    expect(
      diffFeatures([...BASE_FEATURES], [...BASE_FEATURES, 'order']) as {
        added: string[];
        removed: string[];
      },
    ).toEqual({ added: ['order'], removed: [] });
    expect(
      diffFeatures([...BASE_FEATURES, 'order'], [...BASE_FEATURES]) as {
        added: string[];
        removed: string[];
      },
    ).toEqual({ added: [], removed: ['order'] });
  });
});
