import { describe, expect, it } from 'vitest';
import { SCOPE_DOMAINS, type ScopeDomainAvailability } from '@mcc/shared';
import {
  buildPagePermissionSections,
  pageSectionScopes,
  setScopesChecked,
} from './role-permission-view';

const allAvailable = (): ScopeDomainAvailability[] =>
  SCOPE_DOMAINS.map((domain) => ({ ...domain, available: true }));

const flattenScopes = (sections: ReturnType<typeof buildPagePermissionSections>) =>
  sections.flatMap((section) =>
    section.rows.flatMap((row) => [
      ...row.columns.map((column) => column.scope),
      ...row.actions.map((action) => action.scope),
    ]),
  );

describe('buildPagePermissionSections', () => {
  it('所有可用 scope 在页面视图中恰好出现一次', () => {
    const scopes = flattenScopes(buildPagePermissionSections(allAvailable()));
    const expected = SCOPE_DOMAINS.flatMap((domain) => domain.scopes.map((item) => item.scope));
    expect(new Set(scopes).size).toBe(scopes.length);
    expect(new Set(scopes)).toEqual(new Set(expected));
  });

  it('只保留按页面视图，无其他权限分组', () => {
    const sections = buildPagePermissionSections(allAvailable());
    expect(sections.map((section) => section.label)).not.toContain('其他权限');
  });

  it('按侧边分组排列，未开通域不产出分组', () => {
    const sections = buildPagePermissionSections(
      allAvailable().map((domain) =>
        domain.domain === 'packaging' ? { ...domain, available: false } : domain,
      ),
    );
    expect(sections.map((section) => section.label)).not.toContain('设计');
    expect(flattenScopes(sections)).not.toContain('packaging:view');
  });

  it('多页面共用同一权限时合并为一行并标记共用', () => {
    const sections = buildPagePermissionSections(allAvailable());
    const production = sections.find((section) => section.key === 'production')!;
    const row = production.rows.find((item) => item.title.includes('生产批次'))!;
    expect(row.pages).toEqual(['生产批次', '原木领用', '方木产出']);
    expect(row.shared).toBe(true);
    expect(row.columns.map((column) => column.label)).toEqual(['查看', '维护']);

    const finance = sections.find((section) => section.key === 'finance')!;
    expect(finance.rows[0]?.pages).toEqual(['资金流水', '收支汇总']);
  });

  it('动作级权限挂到所属页面行', () => {
    const sections = buildPagePermissionSections(allAvailable());
    const standard = sections.find((section) => section.key === 'standard')!;
    const rowOf = (title: string) => standard.rows.find((row) => row.title === title)!;

    expect(standard.rows.map((row) => row.title)).toEqual([
      '数据看板',
      '项目台账',
      '选题规划池',
      '征集意见',
      '参编单位',
      '归口协会',
    ]);
    expect(rowOf('项目台账').actions.map((action) => action.label)).toEqual([
      '项目导入',
      '项目导出',
      '附件上传',
      '附件删除',
    ]);
    expect(rowOf('选题规划池').actions.map((action) => action.label)).toEqual(['批准立项']);
    expect(rowOf('征集意见').actions.map((action) => action.label)).toEqual([
      '意见导入',
      '意见导出',
    ]);
    expect(rowOf('参编单位').actions.map((action) => action.label)).toEqual(['参编单位导出']);

    const sales = sections.find((section) => section.key === 'sales')!;
    const orderRow = sales.rows.find((row) => row.pages.includes('销售单'))!;
    expect(orderRow.actions).toEqual([{ scope: 'profit:view', label: '材料毛利' }]);
  });

  it('平台页归入系统权限，系统专属行不可分配', () => {
    const sections = buildPagePermissionSections(allAvailable());
    const system = sections.find((section) => section.key === 'system')!;
    const account = system.rows.find((row) => row.title === '账号管理 / 角色管理')!;
    expect(account.systemOnly).toBe(true);
    expect(account.columns.map((column) => column.scope)).toEqual(['account:manage']);
    expect(system.rows.find((row) => row.title === '审计日志')?.systemOnly).toBe(false);
    expect(pageSectionScopes(system)).toEqual(['audit:view']);
  });

  it('分组全选包含挂载的动作权限', () => {
    const sections = buildPagePermissionSections(allAvailable());
    const standard = sections.find((section) => section.key === 'standard')!;
    const scopes = pageSectionScopes(standard);
    expect(scopes).toContain('group_standard:project:import');
    expect(scopes).toContain('group_standard:document:upload');
    expect(scopes).toContain('group_standard:topic:approve');
  });
});

describe('setScopesChecked', () => {
  it('全选补齐整组，系统专属不参与', () => {
    expect(
      setScopesChecked([], ['order:view', 'order:manage', 'account:manage'], true),
    ).toEqual(['order:view', 'order:manage']);
  });

  it('清空只移除目标组，其他权限保留', () => {
    expect(
      setScopesChecked(
        ['order:view', 'order:manage', 'customer:view'],
        ['order:view', 'order:manage'],
        false,
      ),
    ).toEqual(['customer:view']);
  });

  it('重复全选保持幂等', () => {
    const once = setScopesChecked([], ['order:view', 'order:manage'], true);
    expect(setScopesChecked(once, ['order:view', 'order:manage'], true)).toEqual(once);
  });
});
