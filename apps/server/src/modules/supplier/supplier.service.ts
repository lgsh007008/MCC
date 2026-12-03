import { Injectable } from '@nestjs/common';
import { Prisma } from '@mcc/db';
import type {
  SupplierBatchDeleteInput,
  SupplierBatchStatusInput,
  SupplierInput,
  SupplierListQuery,
  SupplierNameCheckQuery,
  SupplierStatusInput,
  SupplierUpdateInput,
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
import type { SupplierDto, SupplierListDto } from './dto/supplier.dto.js';

// 供应商档案（product/supplier.md R-供应商-001；design/supplier.md）。
// 编号 SP + 连字符 + 5 位全局流水；名称不唯一（重名只提示）；停用不可被新采购单选择。
// 累计采购 / 累计付款 / 应付不落本表：由 finance 聚合；唯一金额列是期初应付。

const CODE_RETRY_LIMIT = 3;
const CODE_PREFIX = 'SP-';
const CODE_PAD = 5;

const isoDate = (value: Date): string => value.toISOString().slice(0, 10);

interface SupplierRow {
  id: string;
  code: string;
  name: string;
  contact: string;
  status: 'ACTIVE' | 'INACTIVE';
  note: string;
  openingPayable: Prisma.Decimal;
  ownerId: string;
  ownerName: string;
  createdAt: Date;
}

const toDto = (row: SupplierRow): SupplierDto => ({
  id: row.id,
  code: row.code,
  name: row.name,
  contact: row.contact,
  status: row.status === 'ACTIVE' ? 'active' : 'inactive',
  note: row.note,
  openingPayable: row.openingPayable.toFixed(2),
  ownerId: row.ownerId,
  ownerName: row.ownerName,
  createdAt: isoDate(row.createdAt),
});

const SUPPLIER_SELECT = {
  id: true,
  code: true,
  name: true,
  contact: true,
  status: true,
  note: true,
  openingPayable: true,
  ownerId: true,
  ownerName: true,
  createdAt: true,
} satisfies Prisma.SupplierSelect;

export interface SelectableSupplier {
  id: string;
  code: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
  deleted?: boolean;
}

@Injectable()
export class SupplierService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  private ownerWhere(user: AuthUser): { ownerId?: { in: string[] } } {
    const ids = dataScopeOwnerIds(user, 'supplier:view');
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
    const row = await this.prisma.client.supplier.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, ownerId: true, ownerName: true },
    });
    if (!row) {
      throw problem(404, 'NOT_FOUND', '供应商不存在');
    }
    assertRowInDataScope(user, 'supplier:manage', row.ownerId);
    return row;
  }

  // 编号：取当前最大流水 +1（design/supplier.md §3）；唯一约束兜底并发，冲突重试。
  // 按数值取最大：字符串倒序在 SP-99999 → SP-100000 时会退化，导致永远生成已存在编号。
  private async nextCode(tx: Prisma.TransactionClient): Promise<string> {
    const [latest] = await tx.$queryRaw<Array<{ max: number | null }>>`
      SELECT MAX(CAST(SUBSTRING("code" FROM 4) AS INTEGER)) AS "max"
      FROM "suppliers"
      WHERE "code" ~ '^SP-[0-9]+$' AND "tenant_id" = ${currentTenantId()}
    `;
    const seq = Number(latest?.max ?? 0) + 1;
    return `${CODE_PREFIX}${String(seq).padStart(CODE_PAD, '0')}`;
  }

  async list(query: SupplierListQuery, user: AuthUser): Promise<SupplierListDto> {
    const where: Prisma.SupplierWhereInput = { deletedAt: null, ...this.ownerWhere(user) };
    if (query.name) {
      where.name = { contains: query.name };
    }
    if (query.status) {
      where.status = query.status === 'active' ? 'ACTIVE' : 'INACTIVE';
    }
    const [total, rows] = await Promise.all([
      this.prisma.client.supplier.count({ where }),
      this.prisma.client.supplier.findMany({
        where,
        // 排序（页面模式规范：表头正/倒序）；code 作次级排序保证翻页稳定
        orderBy: [
          { createdAt: query.sortOrder === 'asc' ? 'asc' : 'desc' },
          { code: 'desc' },
        ],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: {
          id: true,
          code: true,
          name: true,
          contact: true,
          status: true,
          note: true,
          openingPayable: true,
          ownerId: true,
          ownerName: true,
          createdAt: true,
        },
      }),
    ]);
    return { total, items: rows.map((row) => toDto(row)) };
  }

  async detail(id: string, user: AuthUser): Promise<SupplierDto> {
    const row = await this.prisma.client.supplier.findFirst({
      where: { id, deletedAt: null },
      select: SUPPLIER_SELECT,
    });
    if (!row || !isRowInDataScope(user, 'supplier:view', row.ownerId)) {
      throw problem(404, 'NOT_FOUND', '供应商不存在');
    }
    return toDto(row);
  }

  async create(input: SupplierInput, user: AuthUser): Promise<SupplierDto> {
    const owner = await this.resolveOwner(input.ownerId, null, user);
    for (let attempt = 0; attempt < CODE_RETRY_LIMIT; attempt++) {
      try {
        const row = await this.prisma.client.$transaction(async (tx) => {
          const code = await this.nextCode(tx);
          return tx.supplier.create({
            data: {
              tenantId: currentTenantId(),
              code,
              name: input.name,
              contact: input.contact,
              openingPayable: input.openingPayable,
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
              openingPayable: true,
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

  async update(id: string, input: SupplierUpdateInput, user: AuthUser): Promise<SupplierDto> {
    const current = await this.findManaged(id, user);
    const owner = await this.resolveOwner(input.ownerId, current, user);
    const result = await this.prisma.client.supplier.updateMany({
      where: { id, deletedAt: null },
      data: {
        name: input.name,
        contact: input.contact,
        openingPayable: input.openingPayable,
        note: input.note,
        ownerId: owner.ownerId,
        ownerName: owner.ownerName,
      },
    });
    if (result.count === 0) {
      throw problem(404, 'NOT_FOUND', '供应商不存在');
    }
    return this.detail(id, user);
  }

  async setStatus(id: string, input: SupplierStatusInput, user: AuthUser): Promise<SupplierDto> {
    await this.findManaged(id, user);
    const result = await this.prisma.client.supplier.updateMany({
      where: { id, deletedAt: null },
      data: { status: input.status === 'active' ? 'ACTIVE' : 'INACTIVE' },
    });
    if (result.count === 0) {
      throw problem(404, 'NOT_FOUND', '供应商不存在');
    }
    return this.detail(id, user);
  }

  async setStatusMany(input: SupplierBatchStatusInput, user: AuthUser): Promise<{ updated: number }> {
    const targets = await this.prisma.client.supplier.findMany({
      where: { id: { in: input.ids }, deletedAt: null },
      select: { id: true, ownerId: true },
    });
    for (const row of targets) {
      assertRowInDataScope(user, 'supplier:manage', row.ownerId);
    }
    const target = input.status === 'active' ? 'ACTIVE' : 'INACTIVE';
    const result = await this.prisma.client.supplier.updateMany({
      where: {
        id: { in: targets.map((row) => row.id) },
        deletedAt: null,
        status: { not: target },
      },
      data: { status: target },
    });
    return { updated: result.count };
  }

  async removeMany(input: SupplierBatchDeleteInput, user: AuthUser): Promise<{ deleted: number }> {
    const targets = await this.prisma.client.supplier.findMany({
      where: { id: { in: input.ids }, deletedAt: null },
      select: { id: true, ownerId: true },
    });
    for (const row of targets) {
      assertRowInDataScope(user, 'supplier:manage', row.ownerId);
    }
    const result = await this.prisma.client.supplier.updateMany({
      where: { id: { in: targets.map((row) => row.id) }, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    return { deleted: result.count };
  }

  async remove(id: string, user: AuthUser): Promise<void> {
    await this.findManaged(id, user);
    const result = await this.prisma.client.supplier.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (result.count === 0) {
      throw problem(404, 'NOT_FOUND', '供应商不存在');
    }
  }

  async nameCheck(query: SupplierNameCheckQuery, user: AuthUser): Promise<{ duplicate: boolean }> {
    const count = await this.prisma.client.supplier.count({
      where: {
        name: query.name,
        deletedAt: null,
        ...(query.excludeId ? { id: { not: query.excludeId } } : {}),
        ...this.ownerWhere(user),
      },
    });
    return { duplicate: count > 0 };
  }

  // ── 公开接口（供 purchase / finance 跨模块调用，技术方案 §4.2）──────────

  // 校验供应商存在且为启用态：新建采购单或更换供应商时调用。
  async assertSelectable(id: string, user?: AuthUser): Promise<SelectableSupplier> {
    const row = await this.prisma.client.supplier.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, code: true, name: true, status: true, ownerId: true },
    });
    if (!row) {
      throw problem(400, 'SUPPLIER_NOT_FOUND', '供应商不存在');
    }
    if (user !== undefined) {
      const allowed = grantedDataScopeOwnerIds(user, 'supplier:view');
      if (allowed !== null && !allowed.includes(row.ownerId)) {
        throw problem(400, 'SUPPLIER_NOT_FOUND', '供应商不存在');
      }
    }
    if (row.status !== 'ACTIVE') {
      throw problem(400, 'SUPPLIER_INACTIVE', '供应商已停用，不能开新单');
    }
    return { id: row.id, code: row.code, name: row.name, status: row.status };
  }

  // 取供应商基本信息（供财务取名称快照）：包含已软删记录并返回 deleted 标志。
  async findById(id: string): Promise<SelectableSupplier | null> {
    const row = await this.prisma.client.supplier.findFirst({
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

  // 批量取期初应付（供 finance 批量计算应付）：返回 id → 金额字符串；含已软删记录。
  async findOpeningPayables(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) {
      return new Map();
    }
    const rows = await this.prisma.client.supplier.findMany({
      where: { id: { in: ids } },
      select: { id: true, openingPayable: true },
    });
    return new Map(rows.map((row) => [row.id, row.openingPayable.toFixed(2)]));
  }
}
