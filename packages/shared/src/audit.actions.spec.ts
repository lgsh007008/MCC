import { describe, expect, it } from 'vitest';
import {
  buildAuditActionCatalog,
  buildAuditActionKey,
  flattenAuditActions,
  parseAuditActionKey,
} from './audit.actions';

// 审计功能与操作选项（design/审计日志.md §6）：按功能分组、只取真实记录、中文显示。

describe('操作组合键', () => {
  it('构建与解析可往返', () => {
    expect(buildAuditActionKey('customer', 'create')).toBe('customer:create');
    expect(parseAuditActionKey('customer:create')).toEqual({
      domain: 'customer',
      action: 'create',
    });
  });

  it('拒绝缺少领域、缺少动作或含多个冒号的组合键', () => {
    expect(parseAuditActionKey('customer')).toBeNull();
    expect(parseAuditActionKey(':create')).toBeNull();
    expect(parseAuditActionKey('customer:')).toBeNull();
    expect(parseAuditActionKey('customer:create:extra')).toBeNull();
  });
});

describe('buildAuditActionCatalog', () => {
  it('按功能分组，扩展名称优先，组内按动作名排序', () => {
    const catalog = buildAuditActionCatalog(
      [
        { domain: 'order', action: 'update', actionLabel: '编辑销售单' },
        { domain: 'auth', action: 'login', actionLabel: '登录' },
        { domain: 'order', action: 'create', actionLabel: '新建销售单' },
      ],
      [{ moduleKey: 'order', name: '销售单（定制）' }],
    );

    const order = catalog.features.find((feature) => feature.key === 'order');
    expect(order?.label).toBe('销售单（定制）');
    expect(order?.actions).toEqual([
      { value: 'order:update', label: '编辑销售单' },
      { value: 'order:create', label: '新建销售单' },
    ].sort((a, b) => a.label.localeCompare(b.label, 'zh-CN')));
    expect(catalog.features.find((feature) => feature.key === 'auth')?.label).toBe('账号与权限');
    expect(catalog.features.map((feature) => feature.label)).toEqual(
      [...catalog.features.map((feature) => feature.label)].sort((a, b) =>
        a.localeCompare(b, 'zh-CN'),
      ),
    );
  });

  it('缺少扩展记录时回退权限目录领域名，再回退原始标识', () => {
    const catalog = buildAuditActionCatalog(
      [
        { domain: 'customer', action: 'create', actionLabel: '新建客户' },
        { domain: 'legacy', action: 'update', actionLabel: null },
      ],
      [],
    );

    expect(catalog.features.find((feature) => feature.key === 'customer')?.label).toBe(
      '客户档案',
    );
    expect(catalog.features.find((feature) => feature.key === 'legacy')?.label).toBe('legacy');
    expect(catalog.features.find((feature) => feature.key === 'legacy')?.actions).toEqual([
      { value: 'legacy:update', label: 'update' },
    ]);
  });

  it('同一领域 + 动作只出现一次，并优先保留非空中文动作名', () => {
    const catalog = buildAuditActionCatalog(
      [
        { domain: 'order', action: 'create', actionLabel: null },
        { domain: 'order', action: 'create', actionLabel: '新建销售单' },
      ],
      [{ moduleKey: 'order', name: '销售单' }],
    );

    expect(catalog.features).toHaveLength(1);
    expect(catalog.features[0]?.actions).toEqual([
      { value: 'order:create', label: '新建销售单' },
    ]);
  });

  it('空来源返回空功能列表', () => {
    expect(buildAuditActionCatalog([], [])).toEqual({ features: [] });
  });
});

describe('flattenAuditActions', () => {
  it('未选功能时合并全部动作，同名动作补功能名', () => {
    const items = flattenAuditActions([
      {
        key: 'order',
        label: '销售单',
        actions: [
          { value: 'order:export', label: '导出' },
          { value: 'order:create', label: '新建销售单' },
        ],
      },
      {
        key: 'purchase',
        label: '采购单',
        actions: [{ value: 'purchase:export', label: '导出' }],
      },
    ]);

    expect(items).toContainEqual({ value: 'order:create', label: '新建销售单' });
    expect(items).toContainEqual({ value: 'order:export', label: '导出（销售单）' });
    expect(items).toContainEqual({ value: 'purchase:export', label: '导出（采购单）' });
  });

  it('无重名时保持纯动作名', () => {
    const items = flattenAuditActions([
      {
        key: 'customer',
        label: '客户档案',
        actions: [{ value: 'customer:create', label: '新建客户' }],
      },
    ]);
    expect(items).toEqual([{ value: 'customer:create', label: '新建客户' }]);
  });
});
