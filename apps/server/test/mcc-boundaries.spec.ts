import path from 'node:path';
import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
// @ts-expect-error 规则文件为纯 ESM，无类型声明
import { mccBoundariesPlugin } from '../../../packages/config/eslint.rules/mcc-boundaries.mjs';

// ADR-014 / 技术方案 §4.4：跨域只读白名单必须在 CI 拦住未登记读表与写操作。
const lint = (code: string, moduleName: string): string[] => {
  const linter = new Linter({ configType: 'flat' });
  return linter
    .verify(
      code,
      [
        {
          files: ['**/*.ts'],
          plugins: { 'mcc-boundaries': mccBoundariesPlugin },
          rules: { 'mcc-boundaries/no-unregistered-model-read': 'error' },
          languageOptions: { ecmaVersion: 2022, sourceType: 'module' },
        },
      ],
      {
        filename: path.resolve(
          process.cwd(),
          'src',
          'modules',
          moduleName,
          `${moduleName}.service.ts`,
        ),
      },
    )
    .map((message) => message.message);
};

describe('跨域读表白名单规则（ADR-014）', () => {
  it('已登记消费方 + 只读方法放行', () => {
    expect(
      lint(
        'this.prisma.client.saleOrder.findMany({ select: { totalAmount: true } });',
        'finance',
      ),
    ).toEqual([]);
    expect(
      lint('tx.purchaseOrder.count({ where: { deletedAt: null } });', 'production'),
    ).toEqual([]);
  });

  it('未登记的表访问被拦截', () => {
    const messages = lint('this.prisma.client.packagingProject.findMany();', 'finance');
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('未登记读取');
  });

  it('已登记模型的写操作被拦截', () => {
    const messages = lint('this.prisma.client.saleOrder.update({ where: { id } });', 'finance');
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('只允许 findMany / count / aggregate / groupBy');
  });

  it('数据主人与测试文件不受限制', () => {
    expect(lint('this.prisma.client.saleOrder.updateMany({});', 'order')).toEqual([]);
    expect(lint('this.prisma.client.saleOrder.findMany();', 'test')).toEqual([]);
  });
});
