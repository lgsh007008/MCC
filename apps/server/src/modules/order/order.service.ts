import { Injectable } from '@nestjs/common';
import { Prisma } from '@mcc/db';
import {
  addAmounts,
  calcLineAmount,
  calcMaterialCostAmount,
  calcMaterialMargin,
  calcMaterialProfit,
  calcOrderTotals,
  calcVolumeM3,
  fromScaled,
  sumVolumes,
  toScaled,
  type SaleOrderInput,
  type SaleOrderItemInput,
  type SaleOrderItemUpdateInput,
  type SaleOrderListQuery,
  type SaleOrderUpdateInput,
} from '@mcc/shared';
import { problem } from '../../common/http-problem.js';
import { PrismaService } from '../../common/prisma.service.js';
import { currentTenantId } from '../../common/prisma-tenant.extension.js';
import type { AuthUser } from '../../common/decorators/current-user.decorator.js';
import {
  AuthService,
  assertRowInDataScope,
  dataScopeOwnerIds,
  isRowInDataScope,
} from '../auth/index.js';
import { CustomerService } from '../customer/index.js';
import { FinanceService } from '../finance/index.js';
import { ProductionService } from '../production/index.js';
import type {
  SaleOrderDto,
  SaleOrderItemResponseDto,
  SaleOrderListItemDto,
  SaleOrderListDto,
  SaleOrderProfitDto,
} from './dto/order.dto.js';

// 单据金额与方量一律以字符串计算（design/order.md §3：纯函数在 @mcc/shared，禁浮点）。
// 落账 Decimal 由字符串构造；展示口径（补零位数）由同一套纯函数归一。

const money = (value: string): string => addAmounts(value, '0.00');
const volume = (value: string): string => sumVolumes([value]);
const cost6 = (value: string): string => fromScaled(toScaled(value, 6), 6);
const isoDate = (value: Date): string => value.toISOString().slice(0, 10);
// Prisma 的 Date 列不接受纯日期字符串，取 UTC 午夜构造（业务日期为日历日，读回即原值）
const toDate = (value: string): Date => new Date(`${value}T00:00:00.000Z`);

const CODE_RETRY_LIMIT = 3;
// 全局编号规范（1-产品文档.md 五）：SO + 连字符 + 5 位全局流水，不含日期
const CODE_PREFIX = 'SO-';
const CODE_PAD = 5;

type RawItem = SaleOrderItemInput | SaleOrderItemUpdateInput;

interface ComputedItem {
  productType: 'SQUARE_TIMBER';
  pricingMode: 'VOLUME' | 'PIECE';
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  pieces: number;
  volumeM3: string;
  price: string;
  lineAmount: string;
  otherAmount: string;
  note: string;
}

// 方量对所有行必算（工资依据）；行金额由计价方式决定（product/order.md R-订单-001）。
function computeItem(raw: RawItem): ComputedItem {
  const volumeM3 = calcVolumeM3(raw.lengthMm, raw.widthMm, raw.heightMm, raw.pieces);
  const pricingMode = raw.pricingMode === 'piece' ? 'PIECE' : 'VOLUME';
  return {
    productType: 'SQUARE_TIMBER',
    pricingMode,
    lengthMm: raw.lengthMm,
    widthMm: raw.widthMm,
    heightMm: raw.heightMm,
    pieces: raw.pieces,
    volumeM3,
    price: money(raw.price),
    lineAmount: calcLineAmount(raw.pricingMode ?? 'volume', volumeM3, raw.pieces, raw.price),
    otherAmount: money(raw.otherAmount),
    note: raw.note,
  };
}

interface ListRow {
  id: string;
  code: string;
  saleDate: Date;
  customerId: string;
  customerName: string;
  ownerId: string;
  ownerName: string;
  totalVolume: Prisma.Decimal;
  subtotalAmount: Prisma.Decimal;
  otherAmount: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
  note: string;
  settlementMode: 'CREDIT' | 'SETTLED';
  receivedAmount: Prisma.Decimal;
  settleAccountId: string | null;
  materialCostStatus: 'PENDING' | 'FINAL';
}

interface DetailOrder extends ListRow {
  deletedAt: Date | null;
  items: Array<{
    id: string;
    seq: number;
    productType: 'SQUARE_TIMBER';
    pricingMode: 'VOLUME' | 'PIECE';
    lengthMm: number;
    widthMm: number;
    heightMm: number;
    pieces: number;
    volumeM3: Prisma.Decimal;
    price: Prisma.Decimal;
    lineAmount: Prisma.Decimal;
    otherAmount: Prisma.Decimal;
    note: string;
  }>;
}

@Injectable()
export class OrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly customers: CustomerService,
    private readonly finance: FinanceService,
    private readonly production: ProductionService,
  ) {}

  private ownerWhere(user: AuthUser): { ownerId?: { in: string[] } } {
    const ids = dataScopeOwnerIds(user, 'order:view');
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

  // 编号：SO-#####（全局流水，不含日期；design/order.md §4）。
  // 事务内取值 + 唯一约束兜底并发，P2002 冲突时重试。
  private nextCode(tx: Prisma.TransactionClient): Promise<string> {
    return tx.saleOrder
      .findFirst({
        where: { code: { startsWith: CODE_PREFIX } },
        orderBy: { code: 'desc' },
        select: { code: true },
      })
      .then((last) => {
        const seq = last ? Number(last.code.slice(CODE_PREFIX.length)) + 1 : 1;
        return `${CODE_PREFIX}${String(seq).padStart(CODE_PAD, '0')}`;
      });
  }

  private toListItem(row: ListRow): SaleOrderListItemDto {
    return {
      id: row.id,
      code: row.code,
      saleDate: isoDate(row.saleDate),
      customerId: row.customerId,
      customerName: row.customerName,
      ownerId: row.ownerId,
      ownerName: row.ownerName,
      totalVolume: volume(row.totalVolume.toString()),
      subtotalAmount: money(row.subtotalAmount.toString()),
      otherAmount: money(row.otherAmount.toString()),
      totalAmount: money(row.totalAmount.toString()),
      note: row.note,
      settlementMode: row.settlementMode === 'SETTLED' ? 'settled' : 'credit',
      receivedAmount: money(row.receivedAmount.toString()),
      settleAccountId: row.settleAccountId,
      materialCostStatus: row.materialCostStatus === 'FINAL' ? 'final' : 'pending',
    };
  }

  private toItemDto(order: ListRow, item: DetailOrder['items'][number]): SaleOrderItemResponseDto {
    return {
      id: item.id,
      seq: item.seq,
      code: `${order.code}-${String(item.seq).padStart(2, '0')}`,
      productType: 'square_timber',
      pricingMode: item.pricingMode === 'PIECE' ? 'piece' : 'volume',
      lengthMm: item.lengthMm,
      widthMm: item.widthMm,
      heightMm: item.heightMm,
      pieces: item.pieces,
      volumeM3: volume(item.volumeM3.toString()),
      price: money(item.price.toString()),
      lineAmount: money(item.lineAmount.toString()),
      otherAmount: money(item.otherAmount.toString()),
      note: item.note,
    };
  }

  async list(query: SaleOrderListQuery, user: AuthUser): Promise<SaleOrderListDto> {
    const where: Prisma.SaleOrderWhereInput = { deletedAt: null, ...this.ownerWhere(user) };
    if (query.customerId) {
      where.customerId = query.customerId;
    }
    if (query.customerName) {
      where.customerName = { contains: query.customerName };
    }
    if (query.dateFrom || query.dateTo) {
      where.saleDate = {};
      if (query.dateFrom) {
        where.saleDate.gte = toDate(query.dateFrom);
      }
      if (query.dateTo) {
        where.saleDate.lte = toDate(query.dateTo);
      }
    }
    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';
    const orderBy: Prisma.SaleOrderOrderByWithRelationInput[] = [];
    if (query.sortBy === 'totalVolume') {
      orderBy.push({ totalVolume: sortOrder });
    } else if (query.sortBy === 'totalAmount') {
      orderBy.push({ totalAmount: sortOrder });
    } else {
      orderBy.push({ saleDate: sortOrder });
    }
    orderBy.push({ createdAt: 'desc' });
    const [total, rows, sums] = await Promise.all([
      this.prisma.client.saleOrder.count({ where }),
      this.prisma.client.saleOrder.findMany({
        where,
        orderBy,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: {
          id: true,
          code: true,
          saleDate: true,
          customerId: true,
          customerName: true,
          ownerId: true,
          ownerName: true,
          totalVolume: true,
          subtotalAmount: true,
          otherAmount: true,
          totalAmount: true,
          note: true,
          settlementMode: true,
          receivedAmount: true,
          settleAccountId: true,
          materialCostStatus: true,
        },
      }),
      // 合计行：对筛选全量 aggregate（排除分页），由接口返回而非前端本地加（页面模式规范）
      this.prisma.client.saleOrder.aggregate({
        where,
        _sum: {
          totalVolume: true,
          subtotalAmount: true,
          otherAmount: true,
          totalAmount: true,
        },
      }),
    ]);
    return {
      total,
      summary: {
        totalVolume: volume(sums._sum.totalVolume?.toString() ?? '0'),
        subtotalAmount: money(sums._sum.subtotalAmount?.toString() ?? '0'),
        otherAmount: money(sums._sum.otherAmount?.toString() ?? '0'),
        totalAmount: money(sums._sum.totalAmount?.toString() ?? '0'),
      },
      items: rows.map((row) => this.toListItem(row)),
    };
  }

  // 打印审计只需要编号快照；不存在 / 已删单 / 范围外返回 404，不暴露其他字段。
  async codeOf(id: string, user: AuthUser): Promise<string> {
    const order = await this.prisma.client.saleOrder.findFirst({
      where: { id, deletedAt: null },
      select: { code: true, ownerId: true },
    });
    if (!order || !isRowInDataScope(user, 'order:view', order.ownerId)) {
      throw problem(404, 'NOT_FOUND', '销售单不存在');
    }
    return order.code;
  }

  async detail(id: string, user: AuthUser): Promise<SaleOrderDto> {
    const order = await this.prisma.client.saleOrder.findUnique({
      where: { id },
      include: {
        items: { where: { deletedAt: null }, orderBy: { seq: 'asc' } },
      },
    });
    if (!order || order.deletedAt !== null || !isRowInDataScope(user, 'order:view', order.ownerId)) {
      throw problem(404, 'NOT_FOUND', '销售单不存在');
    }
    // 客户编号取自客户档案当前记录（经公开接口，不读 customer 表）；名称仍用单据上的快照。
    const customer = await this.customers.findById(order.customerId);
    return {
      ...this.toListItem(order),
      customerCode: customer?.code ?? null,
      customerDeleted: customer?.deleted ?? false,
      items: order.items.map((item) => this.toItemDto(order, item)),
    };
  }

  async create(input: SaleOrderInput, user: AuthUser): Promise<SaleOrderDto> {
    // 客户校验经 customer 公开接口（design/order.md §5）：存在、启用且在当前客户数据范围内才可开单。
    const customer = await this.customers.assertSelectable(input.customerId, user);
    const owner = await this.resolveOwner(input.ownerId, null, user);
    const computed = input.items.map((item) => computeItem(item));
    const totals = calcOrderTotals(
      computed.map((item) => ({
        volumeM3: item.volumeM3,
        lineAmount: item.lineAmount,
        otherAmount: item.otherAmount,
      })),
      money(input.otherAmount),
    );
    // 材料成本快照（product/生产与库存.md R-生产-004）：下单时按当前批次层先进先出扣层；
    // 无有效成本时记 PENDING、金额 0，后续编辑保存本单时尝试补录一次。
    const materialCost = await this.production.calcSaleMaterialCost(computed);
    const materialUnitCost = materialCost.status === 'final' ? materialCost.unitCost : null;
    const materialCostStatus = materialCost.status === 'final' ? 'FINAL' : 'PENDING';
    const materialCostAmount = materialCost.amount;
    const materialCostSnapshottedAt = materialCostStatus === 'FINAL' ? new Date() : null;

    for (let attempt = 0; attempt < CODE_RETRY_LIMIT; attempt++) {
      try {
        const order = await this.prisma.client.$transaction(async (tx) => {
          const code = await this.nextCode(tx);
          const settled = input.settlementMode === 'settled';
          const receivedAmount = settled ? input.receivedAmount ?? totals.totalAmount : '0.00';
          const created = await tx.saleOrder.create({
            data: {
              tenantId: currentTenantId(),
              code,
              saleDate: toDate(input.saleDate),
              customerId: customer.id,
              customerName: customer.name,
              ownerId: owner.ownerId,
              ownerName: owner.ownerName,
              totalVolume: totals.totalVolume,
              subtotalAmount: totals.subtotalAmount,
              otherAmount: money(input.otherAmount),
              totalAmount: totals.totalAmount,
              note: input.note,
              settlementMode: settled ? 'SETTLED' : 'CREDIT',
              receivedAmount,
              settleAccountId: settled ? input.settleAccountId ?? null : null,
              materialUnitCost,
              materialCostAmount,
              materialCostStatus,
              materialCostSnapshottedAt,
            },
          });
          await tx.saleOrderItem.createMany({
            data: computed.map((item, index) => ({
              tenantId: currentTenantId(),
              orderId: created.id,
              seq: index + 1,
              productType: item.productType,
              pricingMode: item.pricingMode,
              lengthMm: item.lengthMm,
              widthMm: item.widthMm,
              heightMm: item.heightMm,
              pieces: item.pieces,
              volumeM3: item.volumeM3,
              price: item.price,
              lineAmount: item.lineAmount,
              otherAmount: item.otherAmount,
              note: item.note,
            })),
          });
          if (materialCost.layers.length > 0) {
            await tx.saleOrderCostLayer.createMany({
              data: materialCost.layers.map((layer, index) => ({
                tenantId: currentTenantId(),
                orderId: created.id,
                seq: index + 1,
                batchCode: layer.batchRef,
                lengthMm: layer.spec.lengthMm,
                widthMm: layer.spec.widthMm,
                heightMm: layer.spec.heightMm,
                volumeM3: layer.volume,
                unitCost: layer.unitCost,
                amount: layer.amount,
              })),
            });
          }
          // 财务联动（design/finance.md §6）：仅现结时同事务生成收款流水，失败则整单回滚
          if (settled && input.settleAccountId) {
            await this.finance.syncSourceCashEntry(tx, user, {
              sourceType: 'sale_order',
              sourceId: created.id,
              sourceCode: created.code,
              direction: 'in',
              category: 'sales_receipt',
              occurredDate: input.saleDate,
              amount: receivedAmount,
              accountId: input.settleAccountId,
              customerId: customer.id,
              customerName: customer.name,
              note: `销售单 ${created.code}`,
            });
          }
          return created;
        });
        return this.detail(order.id, user);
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

  async update(id: string, input: SaleOrderUpdateInput, user: AuthUser): Promise<SaleOrderDto> {
    const existing = await this.prisma.client.saleOrder.findUnique({
      where: { id },
      // 租户扩展的 findUnique 钩子按 tenantId 校验归属，select 必须带出该列，否则异租户误判
      select: {
        id: true,
        code: true,
        deletedAt: true,
        tenantId: true,
        customerId: true,
        customerName: true,
        ownerId: true,
        ownerName: true,
        totalVolume: true,
        materialUnitCost: true,
        materialCostStatus: true,
        materialCostSnapshottedAt: true,
        items: {
          where: { deletedAt: null },
          orderBy: { seq: 'asc' },
          select: { lengthMm: true, widthMm: true, heightMm: true, pieces: true, volumeM3: true },
        },
      },
    });
    if (!existing || existing.deletedAt !== null) {
      throw problem(404, 'NOT_FOUND', '销售单不存在');
    }
    assertRowInDataScope(user, 'order:manage', existing.ownerId);
    const owner = await this.resolveOwner(input.ownerId, existing, user);

    // 客户未变更时不校验启用态（历史单客户可能已停用，仍需可保存）；变更客户则要求启用并重取名称快照。
    const customer =
      existing.customerId === input.customerId
        ? { id: existing.customerId, name: existing.customerName }
        : await this.customers.assertSelectable(input.customerId, user);

    const computed = input.items.map((item) => computeItem(item));
    const totals = calcOrderTotals(
      computed.map((item) => ({
        volumeM3: item.volumeM3,
        lineAmount: item.lineAmount,
        otherAmount: item.otherAmount,
      })),
      money(input.otherAmount),
    );

    // 材料成本快照：已锁定订单沿用原单价 × 新方量；待补订单尝试补一次当前批次层成本。
    let snapshotUnitCost = existing.materialUnitCost?.toString() ?? null;
    let snapshotStatus: 'PENDING' | 'FINAL' = existing.materialCostStatus;
    let snapshotAt = existing.materialCostSnapshottedAt;
    let snapshotAmount: string;
    // null = 保留现有层明细；数组 = 重写（空数组即清空）
    let costLayers: Array<{
      batchRef: string;
      spec: { lengthMm: number; widthMm: number; heightMm: number };
      volume: string;
      unitCost: string;
      amount: string;
    }> | null = null;
    if (snapshotStatus !== 'FINAL' || !snapshotUnitCost) {
      const current = await this.production.calcSaleMaterialCost(computed, existing.code);
      if (current.status === 'final') {
        snapshotUnitCost = current.unitCost;
        snapshotStatus = 'FINAL';
        snapshotAt = new Date();
        snapshotAmount = current.amount;
        costLayers = current.layers;
      } else {
        snapshotUnitCost = null;
        snapshotStatus = 'PENDING';
        snapshotAt = null;
        snapshotAmount = '0.00';
        costLayers = [];
      }
    } else {
      snapshotAmount = calcMaterialCostAmount(totals.totalVolume, snapshotUnitCost);
      const itemsChanged =
        existing.items.length !== computed.length ||
        existing.items.some((item, index) => {
          const next = computed[index];
          return (
            !next ||
            item.lengthMm !== next.lengthMm ||
            item.widthMm !== next.widthMm ||
            item.heightMm !== next.heightMm ||
            item.pieces !== next.pieces ||
            toScaled(item.volumeM3.toString(), 4) !== toScaled(next.volumeM3, 4)
          );
        });
      if (itemsChanged) {
        // 明细或方量变化后原层明细不再对应，清空；成本仍按原单价快照重算
        costLayers = [];
      }
    }

    const itemData = (item: ComputedItem) => ({
      productType: item.productType,
      pricingMode: item.pricingMode,
      lengthMm: item.lengthMm,
      widthMm: item.widthMm,
      heightMm: item.heightMm,
      pieces: item.pieces,
      volumeM3: item.volumeM3,
      price: item.price,
      lineAmount: item.lineAmount,
      otherAmount: item.otherAmount,
      note: item.note,
    });

    await this.prisma.client.$transaction(async (tx) => {
      const settled = input.settlementMode === 'settled';
      const receivedAmount = settled ? input.receivedAmount ?? totals.totalAmount : '0.00';
      await tx.saleOrder.updateMany({
        where: { id },
        data: {
          saleDate: toDate(input.saleDate),
          customerId: customer.id,
          customerName: customer.name,
          ownerId: owner.ownerId,
          ownerName: owner.ownerName,
          totalVolume: totals.totalVolume,
          subtotalAmount: totals.subtotalAmount,
          otherAmount: money(input.otherAmount),
          totalAmount: totals.totalAmount,
          note: input.note,
          settlementMode: settled ? 'SETTLED' : 'CREDIT',
          receivedAmount,
          settleAccountId: settled ? input.settleAccountId ?? null : null,
          materialUnitCost: snapshotUnitCost,
          materialCostAmount: snapshotAmount,
          materialCostStatus: snapshotStatus,
          materialCostSnapshottedAt: snapshotAt,
        },
      });

      // 明细同步：已有行按 id 原位更新；新行追加行序；被移除的行软删（行序作废、不回改不重排）
      const allItems = await tx.saleOrderItem.findMany({
        where: { orderId: id },
        select: { id: true, seq: true },
      });
      let nextSeq = allItems.reduce((max, row) => Math.max(max, row.seq), 0);
      const existingIds = new Set(allItems.map((row) => row.id));
      const keepIds = new Set<string>();
      for (const item of input.items) {
        const computedItem = computeItem(item);
        if (item.id && existingIds.has(item.id)) {
          keepIds.add(item.id);
          await tx.saleOrderItem.updateMany({
            where: { id: item.id, orderId: id },
            data: itemData(computedItem),
          });
        } else {
          nextSeq += 1;
          await tx.saleOrderItem.create({
            data: { tenantId: currentTenantId(), orderId: id, seq: nextSeq, ...itemData(computedItem) },
          });
        }
      }
      const removeIds = [...existingIds].filter((itemId) => !keepIds.has(itemId));
      if (removeIds.length > 0) {
        await tx.saleOrderItem.updateMany({
          where: { id: { in: removeIds } },
          data: { deletedAt: new Date() },
        });
      }

      if (costLayers !== null) {
        await tx.saleOrderCostLayer.deleteMany({ where: { orderId: id } });
        if (costLayers.length > 0) {
          await tx.saleOrderCostLayer.createMany({
            data: costLayers.map((layer, index) => ({
              tenantId: currentTenantId(),
              orderId: id,
              seq: index + 1,
              batchCode: layer.batchRef,
              lengthMm: layer.spec.lengthMm,
              widthMm: layer.spec.widthMm,
              heightMm: layer.spec.heightMm,
              volumeM3: layer.volume,
              unitCost: layer.unitCost,
              amount: layer.amount,
            })),
          });
        }
      }

      // 财务联动（design/finance.md §6）：现结同步收款流水，改为赊销则软删
      if (settled && input.settleAccountId) {
        await this.finance.syncSourceCashEntry(tx, user, {
          sourceType: 'sale_order',
          sourceId: id,
          sourceCode: existing.code,
          direction: 'in',
          category: 'sales_receipt',
          occurredDate: input.saleDate,
          amount: receivedAmount,
          accountId: input.settleAccountId,
          customerId: customer.id,
          customerName: customer.name,
          note: `销售单 ${existing.code}`,
        });
      } else {
        await this.finance.removeSourceCashEntries(tx, 'sale_order', [id]);
      }
    });

    return this.detail(id, user);
  }

  // 材料毛利快照（design/order.md §5）：主详情不返回成本字段，仅本接口在 profit:view 下返回。
  async profit(id: string, user: AuthUser): Promise<SaleOrderProfitDto> {
    const order = await this.prisma.client.saleOrder.findUnique({
      where: { id },
      select: {
        id: true,
        code: true,
        deletedAt: true,
        tenantId: true,
        ownerId: true,
        totalAmount: true,
        receivedAmount: true,
        settlementMode: true,
        materialUnitCost: true,
        materialCostAmount: true,
        materialCostStatus: true,
        materialCostSnapshottedAt: true,
        costLayers: {
          where: { deletedAt: null },
          orderBy: { seq: 'asc' },
          select: {
            batchCode: true,
            lengthMm: true,
            widthMm: true,
            heightMm: true,
            volumeM3: true,
            unitCost: true,
            amount: true,
          },
        },
      },
    });
    if (!order || order.deletedAt !== null || !isRowInDataScope(user, 'order:view', order.ownerId)) {
      throw problem(404, 'NOT_FOUND', '销售单不存在');
    }
    const revenue = money(
      order.settlementMode === 'SETTLED' ? order.receivedAmount.toString() : order.totalAmount.toString(),
    );
    const materialCostAmount = money(order.materialCostAmount.toString());
    const unitCost = order.materialUnitCost
      ? cost6(order.materialUnitCost.toString())
      : null;
    const costLayers = order.costLayers.map((layer) => ({
      batchCode: layer.batchCode,
      lengthMm: layer.lengthMm,
      widthMm: layer.widthMm,
      heightMm: layer.heightMm,
      volumeM3: volume(layer.volumeM3.toString()),
      unitCost: cost6(layer.unitCost.toString()),
      amount: money(layer.amount.toString()),
    }));
    if (order.materialCostStatus !== 'FINAL') {
      return {
        orderId: order.id,
        code: order.code,
        revenue,
        materialUnitCost: unitCost,
        materialCostAmount,
        materialCostStatus: 'pending',
        materialProfit: null,
        materialMargin: null,
        snapshottedAt: order.materialCostSnapshottedAt?.toISOString() ?? null,
        costLayers,
      };
    }
    const materialProfit = calcMaterialProfit(revenue, materialCostAmount);
    return {
      orderId: order.id,
      code: order.code,
      revenue,
      materialUnitCost: unitCost,
      materialCostAmount,
      materialCostStatus: 'final',
      materialProfit,
      materialMargin: calcMaterialMargin(materialProfit, revenue),
      snapshottedAt: order.materialCostSnapshottedAt?.toISOString() ?? null,
      costLayers,
    };
  }

  // 客户维度累计方量（product/customer.md 累计下单方量；design/order.md §5）：
  // 未软删销售单按 customer_id 汇总；每一行都有方量（工资依据），不再有「其他」类型例外。
  // 用 findMany 后本地汇总而非 groupBy：租户条件由数据访问层统一附加，groupBy 不在扩展钩子内。
  async customerVolumeSummary(customerIds: string[], user: AuthUser): Promise<{
    items: Array<{ customerId: string; totalVolume: string; orderCount: number }>;
  }> {
    const rows = await this.prisma.client.saleOrder.findMany({
      where: { deletedAt: null, customerId: { in: customerIds }, ...this.ownerWhere(user) },
      select: { customerId: true, totalVolume: true },
    });
    const buckets = new Map<string, { volumes: string[]; count: number }>();
    for (const row of rows) {
      const bucket = buckets.get(row.customerId) ?? { volumes: [], count: 0 };
      bucket.volumes.push(row.totalVolume.toString());
      bucket.count += 1;
      buckets.set(row.customerId, bucket);
    }
    return {
      items: customerIds.map((customerId) => {
        const bucket = buckets.get(customerId);
        return {
          customerId,
          totalVolume: sumVolumes(bucket?.volumes ?? []),
          orderCount: bucket?.count ?? 0,
        };
      }),
    };
  }

  // 删除 = 软删除（技术方案 §5.1）：编号不回收，列表默认不可见；财务事件一并软删（同事务）
  async remove(id: string, user: AuthUser): Promise<void> {
    const current = await this.prisma.client.saleOrder.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, ownerId: true },
    });
    if (!current) {
      throw problem(404, 'NOT_FOUND', '销售单不存在');
    }
    assertRowInDataScope(user, 'order:manage', current.ownerId);
    const result = await this.prisma.client.$transaction(async (tx) => {
      const updated = await tx.saleOrder.updateMany({
        where: { id, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      if (updated.count > 0) {
        await this.finance.syncSaleOrderRemoval(tx, [id]);
      }
      return updated;
    });
    if (result.count === 0) {
      throw problem(404, 'NOT_FOUND', '销售单不存在');
    }
  }

  // 批量删除：仅命中未删行，不存在 / 已删行静默跳过（页面模式规范：多选 + 批量操作）
  async removeMany(ids: string[], user: AuthUser): Promise<{ deleted: number }> {
    const targets = await this.prisma.client.saleOrder.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { id: true, ownerId: true },
    });
    for (const row of targets) {
      assertRowInDataScope(user, 'order:manage', row.ownerId);
    }
    return this.prisma.client.$transaction(async (tx) => {
      const result = await tx.saleOrder.updateMany({
        where: { id: { in: targets.map((row) => row.id) }, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      const deletedIds = await tx.saleOrder.findMany({
        where: { id: { in: targets.map((row) => row.id) }, deletedAt: { not: null } },
        select: { id: true },
      });
      await this.finance.syncSaleOrderRemoval(
        tx,
        deletedIds.map((row) => row.id),
      );
      return { deleted: result.count };
    });
  }
}