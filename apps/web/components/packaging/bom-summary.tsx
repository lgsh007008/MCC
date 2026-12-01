'use client';

import * as React from 'react';
import { MATERIAL_KIND_LABELS, type PalletBom, type PalletIssue } from '@mcc/shared';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface PalletBomSummaryProps {
  bom: PalletBom;
  productionQuantity?: number;
  issues: PalletIssue[];
  showIssues?: boolean;
  showMetrics?: boolean;
  dense?: boolean;
}

// BOM 汇总（design/包装设计.md §9.2）：右栏「料单」页与报告页共用工作台紧凑表
// （表头 12 / 34，单元格 13，行高 36）；报告页等非 dense 场景保持默认表。
export function BomSummary({
  bom,
  productionQuantity = 1,
  issues,
  showIssues = true,
  showMetrics = true,
  dense = false,
}: PalletBomSummaryProps): React.ReactElement {
  const metrics = [
    { label: '净体积', value: `${bom.netVolumeM3.toFixed(5)} m³` },
    { label: '采购体积', value: `${bom.grossVolumeM3.toFixed(5)} m³` },
    { label: '估算重量', value: `${bom.weightKg.toFixed(1)} kg` },
    { label: '材料费', value: `¥${bom.materialCost.toFixed(2)}` },
    { label: '加工费', value: `¥${bom.processCost.toFixed(2)}` },
  ];
  return (
    <div className="grid gap-2">
      {showMetrics ? (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
          {metrics.map((metric) => (
            <div
              key={metric.label}
              className="rounded-lg border border-border bg-muted/20 px-3 py-2"
            >
              <div className="text-wb-meta text-muted-foreground">{metric.label}</div>
              <div className="text-wb-body font-semibold tabular-nums">{metric.value}</div>
            </div>
          ))}
        </div>
      ) : null}
      <Table
        density={dense ? 'dense' : 'default'}
        containerClassName={
          dense ? 'rounded-none border border-border' : 'rounded-lg border border-border'
        }
      >
        <TableHeader>
          <TableRow>
            <TableHead>构件</TableHead>
            <TableHead>材料</TableHead>
            <TableHead>材料类型</TableHead>
            <TableHead className="text-right">净用量</TableHead>
            <TableHead className="text-right">净体积</TableHead>
            <TableHead className="text-right">采购体积</TableHead>
            <TableHead className="text-right">重量</TableHead>
            <TableHead className="text-right">材料费</TableHead>
            <TableHead>来源</TableHead>
            <TableHead>依据</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {bom.items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={10} className="text-center text-muted-foreground">
                暂无构件
              </TableCell>
            </TableRow>
          ) : (
            bom.items.map((item) => (
              <TableRow key={`${item.componentIndex}-${item.name}`}>
                <TableCell>{item.name}</TableCell>
                <TableCell>{item.materialName}</TableCell>
                <TableCell>{MATERIAL_KIND_LABELS[item.materialKind]}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {item.usageNet.toFixed(2)} {item.usageUnit}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {item.netVolumeM3.toFixed(5)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {item.grossVolumeM3.toFixed(5)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {item.weightKg.toFixed(1)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  ¥{item.materialCost.toFixed(2)}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <span
                    className={
                      item.sourceText === '手动'
                        ? 'rounded bg-warning-bg px-1.5 py-0.5 text-wb-meta text-warning'
                        : 'text-wb-meta text-muted-foreground'
                    }
                  >
                    {item.sourceText}
                  </span>
                </TableCell>
                <TableCell className="text-wb-meta text-muted-foreground">{item.basisText}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      {productionQuantity > 1 ? (
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2 text-wb-meta text-muted-foreground">
          制作合计（{productionQuantity} 件）：净体积{' '}
          {(bom.netVolumeM3 * productionQuantity).toFixed(5)} m³ · 重量{' '}
          {(bom.weightKg * productionQuantity).toFixed(1)} kg · 材料 + 加工 ¥
          {((bom.materialCost + bom.processCost) * productionQuantity).toFixed(2)}
        </div>
      ) : null}
      {bom.byMaterialKind.length > 0 ? (
        <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg border border-border bg-muted/20 px-3 py-2 text-wb-meta text-muted-foreground">
          <span className="font-semibold text-foreground">材料类型汇总</span>
          {bom.byMaterialKind.map((group) => (
            <span key={group.kind}>
              {group.label} {group.usageNet.toFixed(2)} {group.usageUnit}
              <span className="ml-1 text-foreground/50">/ ¥{group.materialCost.toFixed(2)}</span>
            </span>
          ))}
        </div>
      ) : null}
      {showIssues ? (
        issues.length ? (
          <div className="grid gap-1 rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-xs text-warning">
            {issues.map((issue) => (
              <div key={issue.message}>
                {issue.level === 'error' ? '错误：' : '提示：'}
                {issue.message}
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-lg border border-success-border bg-success-bg px-3 py-2 text-xs text-success">
            基础结构检查通过；本页只校验几何与料单，不代表承载合格。
          </div>
        )
      ) : null}
    </div>
  );
}
