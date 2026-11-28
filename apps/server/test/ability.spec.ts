import { describe, expect, it } from 'vitest';
import { checkAbilities, type AbilityDeclaration } from '../src/modules/tenant/ability.js';

// 能力契约（ADR-018）：依赖按能力名声明；启用时校验 requires 有提供者、能力位唯一。
// 当前注册表没有模块声明依赖，这里用合成声明验证机制本身。
const declarations: AbilityDeclaration[] = [
  { moduleKey: 'customer', provides: ['customer_directory'] },
  { moduleKey: 'customer_v2', provides: ['customer_directory'] },
  { moduleKey: 'packaging', requires: ['customer_directory'] },
  { moduleKey: 'packaging_free' },
  { moduleKey: 'self_sufficient', provides: ['own_data'], requires: ['own_data'] },
];

describe('checkAbilities', () => {
  it('无依赖声明：任何启用都通过', () => {
    expect(checkAbilities(declarations, [], ['packaging_free'])).toEqual({
      missing: [],
      conflicts: [],
    });
  });

  it('依赖由已启用模块满足', () => {
    expect(checkAbilities(declarations, ['customer'], ['packaging'])).toEqual({
      missing: [],
      conflicts: [],
    });
  });

  it('依赖由本次启用集合内部满足（整包安装）', () => {
    expect(checkAbilities(declarations, [], ['customer', 'packaging'])).toEqual({
      missing: [],
      conflicts: [],
    });
  });

  it('依赖缺失返回能力名', () => {
    expect(checkAbilities(declarations, [], ['packaging'])).toEqual({
      missing: ['customer_directory'],
      conflicts: [],
    });
  });

  it('模块自身提供自身需要的能力时通过', () => {
    expect(checkAbilities(declarations, [], ['self_sufficient'])).toEqual({
      missing: [],
      conflicts: [],
    });
  });

  it('同一能力位被两个启用模块提供时报冲突', () => {
    expect(checkAbilities(declarations, ['customer'], ['customer_v2'])).toEqual({
      missing: [],
      conflicts: ['customer_directory'],
    });
  });

  it('候选集合内部重复提供同一能力位同样冲突', () => {
    expect(checkAbilities(declarations, [], ['customer', 'customer_v2'])).toEqual({
      missing: [],
      conflicts: ['customer_directory'],
    });
  });

  it('重复启用已启用模块自身不算冲突', () => {
    expect(checkAbilities(declarations, ['customer'], ['customer'])).toEqual({
      missing: [],
      conflicts: [],
    });
  });
});
