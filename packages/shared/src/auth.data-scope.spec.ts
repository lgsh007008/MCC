import { describe, expect, it } from 'vitest';
import {
  DATA_SCOPE_RESOURCES,
  DATA_SCOPE_TYPES,
  dataScopeMetaForScope,
  defaultDataScopeType,
  isInResolvedDataScope,
  normalizeScopeType,
} from './auth.data-scope';

// 角色级数据范围元数据（ADR-021 / R-账号与权限-008）：
// 资源与动作登记是前后端共用事实源，默认值与共享资源约束在此兜底。

describe('数据范围资源注册表', () => {
  it('每个动作都能反查所属资源，且 scope 不重复登记', () => {
    const scopes = DATA_SCOPE_RESOURCES.flatMap((resource) =>
      resource.actions.map((action) => action.scope),
    );
    expect(new Set(scopes).size).toBe(scopes.length);
    for (const scope of scopes) {
      expect(dataScopeMetaForScope(scope)).toBeDefined();
    }
  });

  it('默认值：查看全部、维护 / 删除仅本人、导入 / 导出 / 批准 / 上传跟随查看', () => {
    expect(defaultDataScopeType('group_standard:project:view')).toBe('ALL');
    expect(defaultDataScopeType('group_standard:project:manage')).toBe('SELF');
    expect(defaultDataScopeType('group_standard:document:delete')).toBe('SELF');
    expect(defaultDataScopeType('group_standard:project:import')).toBe('INHERIT');
    expect(defaultDataScopeType('group_standard:project:export')).toBe('INHERIT');
    expect(defaultDataScopeType('group_standard:topic:approve')).toBe('INHERIT');
    expect(defaultDataScopeType('group_standard:document:upload')).toBe('INHERIT');
  });

  it('共享资源只允许全部；维护动作不接受跟随查看', () => {
    const shared = dataScopeMetaForScope('group_standard:association:view');
    expect(shared?.resource.scopeMode).toBe('SHARED');
    expect(normalizeScopeType(shared!.resource, shared!.action, 'CUSTOM')).toBe('ALL');

    const manage = dataScopeMetaForScope('group_standard:project:manage');
    expect(normalizeScopeType(manage!.resource, manage!.action, 'INHERIT')).toBe('SELF');
  });

  it('解析后的范围判定：全部 / 仅本人 / 指定人员', () => {
    expect(isInResolvedDataScope(undefined, 'u1')).toBe(true);
    expect(isInResolvedDataScope({ type: 'ALL', userIds: [] }, 'u1')).toBe(true);
    expect(isInResolvedDataScope({ type: 'SELF', userIds: ['u1'] }, 'u2')).toBe(false);
    expect(isInResolvedDataScope({ type: 'CUSTOM', userIds: ['u1', 'u2'] }, 'u2')).toBe(true);
    expect(isInResolvedDataScope({ type: 'SELF', userIds: ['u1'] }, null)).toBe(false);
  });

  it('范围类型枚举保持稳定', () => {
    expect([...DATA_SCOPE_TYPES]).toEqual(['ALL', 'SELF', 'CUSTOM', 'INHERIT']);
  });
});
