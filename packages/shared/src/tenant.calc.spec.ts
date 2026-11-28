import { describe, expect, it } from 'vitest';

import {
  BASE_FEATURES,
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
