import { Injectable } from '@nestjs/common';
import { Prisma } from '@mcc/db';
import type {
  CustomerBatchDeleteInput,
  CustomerBatchStatusInput,
  CustomerInput,
  CustomerListQuery,
  CustomerNameCheckQuery,
  CustomerStatusInput,
  CustomerUpdateInput,
} from '@mcc/shared';
import { problem } from '../../common/http-problem.js';
import { PrismaService } from '../../common/prisma.service.js';
import { currentTenantId } from '../../common/prisma-tenant.extension.js';
import type { AuthUser } from '../../common/decorators/current-user.decorator.js';
import {
  AuthService,
  assertRowInDataScope,
  dataScopeOwnerIds,
  grantedDataScopeOwnerIds,
  isRowInDataScope,
} from '../auth/index.js';
import type { CustomerDto, CustomerListDto } from './dto/customer.dto.js';

// 客户档案（product/customer.md R-客户-001；design/customer.md）。
// 编号 CT + 连字符 + 5 位全局流水（不含日期，见 1-产品文档.md 五）；名称不唯一（重名只提示）；
// 停用不可被新单选择；不提供删除。累计下单方量不落本表：由 order 域按未软删销售单聚合。

const CODE_RETRY_LIMIT = 3;
const CODE_PREFIX = 'CT-';
const CODE_PAD = 5;

const isoDate = (value: Date): string => value.toISOString().slice(0, 10);

interface CustomerRow {
  id: string;
  code: string;
  name: string;
  contact: string;
  status: 'ACTIVE' | 'INACTIVE';
  note: string;
  openingDebt: Prisma.Decimal;
  ownerId: string;
  ownerName: string;
  createdAt: Date;
}

const toDto = (row: CustomerRow): CustomerDto => ({
  id: row.id,
  code: row.code,
  name: row.name,
  contact: row.contact,
  status: row.status === 'ACTIVE' ? 'active' : 'inactive',
  note: row.note,
  openingDebt: row.openingDebt.toFixed(2),
  ownerId: row.ownerId,
  ownerName: row.ownerName,
  createdAt: isoDate(row.createdAt),
});

const CUSTOMER_SELECT = {
  id: true,
  code: true,
  name: true,
  contact: true,
  status: true,
  note: true,
  openingDebt: true,
  ownerId: true,
  ownerName: true,
  createdAt: true,
} satisfies Prisma.CustomerSelect;

export interface SelectableCustomer {
  id: string;
  code: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
  deleted?: boolean;
}

@Injectable()
export class CustomerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  private ownerWhere(user: AuthUser): { ownerId?: { in: string[] } } {
    const ids = dataScopeOwnerIds(user, 'customer:view');
    return ids === null ? {} : { ownerId: { in: ids } };
  }

  private async resolveOwner(
    ownerId: string | undefined,
    current: { ownerId: string; ownerName: string } | null,
    user: AuthUser,
  ): Promise<{ ownerId: string; ownerName: string }> {
    const targetId = ownerId ?? current?.ownerId ?? user.userId;
    if (current && targetId === current.ownerId) {
      return { ownerId: current.ownerId, ownerName: current.ownerName };
    }
    const owner = await this.auth.assertActiveUser(targetId);
    return { ownerId: owner.id, ownerName: owner.name };
  }

  private async findManaged(id: string, user: AuthUser): Promise<{
    id: string;
    ownerId: string;
    ownerName: string;
  }> {
    const row = await this.prisma.client.customer.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, ownerId: true, ownerName: true },
    });
    if (!row) {
      throw problem(404, 'NOT_FOUND', '客户不存在');
    }
    assertRowInDataScope(user, 'customer:manage', row.ownerId);
    return row;
  }

  // 编号：取当前最大流水 +1（design/customer.md §3）；唯一约束兜底并发，冲突重试。
  // 按数值取最大：字符串倒序在 CT-99999 → CT-100000 时会退化，导致永远生成已存在编号。
  private async nextCode(tx: Prisma.TransactionClient): Promise<string> {
    const [latest] = await tx.$queryRaw<Array<{ max: number | null }>>`
      SELECT MAX(CAST(SUBSTRING("code" FROM 4) AS INTEGER)) AS "max"
      FROM "customers"
      WHERE "code" ~ '^CT-[0-9]+$' AND "tenant_id" = ${currentTenantId()}
    `;
    const seq = Number(latest?.max ?? 0) + 1;
    return `${CODE_PREFIX}${String(seq).padStart(CODE_PAD, '0')}`;
  }

  async list(query: CustomerListQuery, user: AuthUser): Promise<CustomerListDto> {
    const where: Prisma.CustomerWhereInput = { deletedAt: null };
    const scopeOwnerIds = dataScopeOwnerIds(user, 'customer:view');
    if (query.ownerId) {
      where.ownerId =
        scopeOwnerIds === null
          ? query.ownerId
          : scopeOwnerIds.includes(query.ownerId)
            ? query.ownerId
            : { in: [] };
    } else if (scopeOwnerIds !== null) {
      where.ownerId = { in: scopeOwnerIds };
    }
    if (query.name) {
      where.name = { contains: query.name };
    }
    if (query.status) {
      where.status = query.status === 'active' ? 'ACTIVE' : 'INACTIVE';
    }
    const [total, rows] = await Promise.all([
      this.prisma.client.customer.count({ where }),
      this.prisma.client.customer.findMany({
        where,
        orderBy: { createdAt: query.sortOrder === 'asc' ? 'asc' : 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: {
          id: true,
          code: true,
          name: true,
          contact: true,
          status: true,
          note: true,
          openingDebt: true,
          ownerId: true,
          ownerName: true,
          createdAt: true,
        },
      }),
    ]);
    return { total, items: rows.map((row) => toDto(row)) };
  }

  async detail(id: string, user: AuthUser): Promise<CustomerDto> {
    const row = await this.prisma.client.customer.findFirst({
      where: { id, deletedAt: null },
      select: CUSTOMER_SELECT,
    });
    if (!row || !isRowInDataScope(user, 'customer:view', row.ownerId)) {
      throw problem(404, 'NOT_FOUND', '客户不存在');
    }
    return toDto(row);
  }

  async create(input: CustomerInput, user: AuthUser): Promise<CustomerDto> {
    const owner = await this.resolveOwner(input.ownerId, null, user);
    for (let attempt = 0; attempt < CODE_RETRY_LIMIT; attempt++) {
      try {
        const row = await this.prisma.client.$transaction(async (tx) => {
          const code = await this.nextCode(tx);
          return tx.customer.create({
            data: {
              tenantId: currentTenantId(),
              code,
              name: input.name,
              contact: input.contact,
              openingDebt: input.openingDebt,
              note: input.note,
              ownerId: owner.ownerId,
              ownerName: owner.ownerName,
            },
            select: {
              id: true,
              code: true,
              name: true,
              contact: true,
              status: true,
              note: true,
              openingDebt: true,
              ownerId: true,
              ownerName: true,
              createdAt: true,
            },
          });
        });
        return toDto(row);
      } catch (error) {
        if (
          attempt < CODE_RETRY_LIMIT - 1 &&
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          continue;
        }
        throw error;
      }
    }
    throw new Error('unreachable');
  }

  async update(id: string, input: CustomerUpdateInput, user: AuthUser): Promise<CustomerDto> {
    const current = await this.findManaged(id, user);
    const owner = await this.resolveOwner(input.ownerId, current, user);
    const result = await this.prisma.client.customer.updateMany({
      where: { id, deletedAt: null },
      data: {
        name: input.name,
        contact: input.contact,
        openingDebt: input.openingDebt,
        note: input.note,
        ownerId: owner.ownerId,
        ownerName: owner.ownerName,
      },
    });
    if (result.count === 0) {
      throw problem(404, 'NOT_FOUND', '客户不存在');
    }
    return this.detail(id, user);
  }

  async setStatus(id: string, input: CustomerStatusInput, user: AuthUser): Promise<CustomerDto> {
    await this.findManaged(id, user);
    const result = await this.prisma.client.customer.updateMany({
      where: { id, deletedAt: null },
      data: { status: input.status === 'active' ? 'ACTIVE' : 'INACTIVE' },
    });
    if (result.count === 0) {
      throw problem(404, 'NOT_FOUND', '客户不存在');
    }
    return this.detail(id, user);
  }

  // 批量启用 / 停用（product/customer.md 列表页批量操作）：
  // 只更新与目标状态不同的未删行，已处于目标状态 / 不存在 / 已删的静默跳过，返回实际变更条数。
  async setStatusMany(input: CustomerBatchStatusInput, user: AuthUser): Promise<{ updated: number }> {
    const targets = await this.prisma.client.customer.findMany({
      where: { id: { in: input.ids }, deletedAt: null },
      select: { id: true, ownerId: true },
    });
    for (const row of targets) {
      assertRowInDataScope(user, 'customer:manage', row.ownerId);
    }
    const target = input.status === 'active' ? 'ACTIVE' : 'INACTIVE';
    const result = await this.prisma.client.customer.updateMany({
      where: {
        id: { in: targets.map((row) => row.id) },
        deletedAt: null,
        status: { not: target },
      },
      data: { status: target },
    });
    return { updated: result.count };
  }

  // 批量删除（软删除；不存在 / 已删的静默跳过）
  async removeMany(input: CustomerBatchDeleteInput, user: AuthUser): Promise<{ deleted: number }> {
    const targets = await this.prisma.client.customer.findMany({
      where: { id: { in: input.ids }, deletedAt: null },
      select: { id: true, ownerId: true },
    });
    for (const row of targets) {
      assertRowInDataScope(user, 'customer:manage', row.ownerId);
    }
    const result = await this.prisma.client.customer.updateMany({
      where: { id: { in: targets.map((row) => row.id) }, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return { deleted: result.count };
  }

  // 删除 = 软删除（product/customer.md 删除规则）：编号不回收；已删返回 404
  async remove(id: string, user: AuthUser): Promise<void> {
    await this.findManaged(id, user);
    const result = await this.prisma.client.customer.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (result.count === 0) {
      throw problem(404, 'NOT_FOUND', '客户不存在');
    }
  }

  // 重名检查（product/customer.md 重名规则）：只提示不阻断，故单独提供轻量查询。
  async nameCheck(query: CustomerNameCheckQuery, user: AuthUser): Promise<{ duplicate: boolean }> {
    const count = await this.prisma.client.customer.count({
      where: {
        name: query.name,
        deletedAt: null,
        ...(query.excludeId ? { id: { not: query.excludeId } } : {}),
        ...this.ownerWhere(user),
      },
    });
    return { duplicate: count > 0 };
  }

  // ── 公开接口（供 order 等模块跨模块调用，技术方案 §4.2）──────────────

  // 校验客户存在且为启用态：新建单或更换客户时调用；停用客户拒绝。
  async assertSelectable(id: string, user?: AuthUser): Promise<SelectableCustomer> {
    const row = await this.prisma.client.customer.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, code: true, name: true, status: true, ownerId: true },
    });
    if (!row) {
      throw problem(400, 'CUSTOMER_NOT_FOUND', '客户不存在');
    }
    if (user !== undefined) {
      const allowed = grantedDataScopeOwnerIds(user, 'customer:view');
      if (allowed !== null && !allowed.includes(row.ownerId)) {
        throw problem(400, 'CUSTOMER_NOT_FOUND', '客户不存在');
      }
    }
    if (row.status !== 'ACTIVE') {
      throw problem(400, 'CUSTOMER_INACTIVE', '客户已停用，不能开新单');
    }
    return { id: row.id, code: row.code, name: row.name, status: row.status };
  }

  // 取客户基本信息（供订单详情展示编号等）：包含已软删记录并返回 deleted 标志，
  // 历史订单据此标注「已删除」；新单校验仍走 assertSelectable（排除已删）。
  async findById(id: string): Promise<SelectableCustomer | null> {
    const row = await this.prisma.client.customer.findFirst({
      where: { id },
      select: { id: true, code: true, name: true, status: true, deletedAt: true },
    });
    if (!row) {
      return null;
    }
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      status: row.status,
      deleted: row.deletedAt !== null,
    };
  }

  // 批量取期初欠款（供 finance 批量计算应收，design/customer.md §5）：
  // 返回 id → 金额字符串；包含已软删记录，保证历史应收口径不因删除而漂移。
  async findOpeningDebts(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.prisma.client.customer.findMany({
      where: { id: { in: ids } },
      select: { id: true, openingDebt: true },
    });
    return new Map(rows.map((row) => [row.id, row.openingDebt.toFixed(2)]));
  }
}
