'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { PrinterIcon } from 'lucide-react';
import {
  buildCrateGeometry,
  buildDividerGeometry,
  buildDunnageGeometry,
  buildExpakGeometry,
  buildFrameGeometry,
  buildPalletGeometry,
  buildUnitDrawingSheets,
  calcPalletBom,
  calcSteelHardwareBom,
  evaluatePackagingConclusion,
  expakBoxTypeOf,
  expakDefaultFeatures,
  PACKAGING_CONCLUSION_LABELS,
  PACKAGING_CONCLUSION_THRESHOLDS,
  PACKAGING_UNIT_TYPE_LABELS,
  PALLET_ROLE_LABELS,
  resolveSteelBandWidth,
  validateCrateStructure,
  validateDividerStructure,
  validateDunnageStructure,
  validateExpakStructure,
  validateFrameStructure,
  validatePalletStructure,
  type ApiSchemas,
  type PalletComponentInput,
  type PalletComponentRole,
  type PalletMaterialLike,
  type PalletTemplateType,
  type PackagingUnitType,
} from '@mcc/shared';
import { usePageCrumb } from '@/components/admin/page-breadcrumb';
import { Button, buttonVariants } from '@/components/ui/button';
import { SheetView } from '@/components/packaging/sheet-view';
import { api } from '@/lib/api';

type PackagingProjectDto = ApiSchemas['PackagingProjectDto'];
type PackagingMaterialDto = ApiSchemas['PackagingMaterialDto'];

const toComponents = (
  items: PackagingProjectDto['units'][number]['parts'],
): PalletComponentInput[] =>
  items.map((item) => ({
    role: item.role as PalletComponentRole,
    name: item.name,
    materialCode: item.materialCode,
    orientation: item.orientation === 'y' ? 'y' : 'x',
    lengthMm: item.lengthMm,
    widthMm: item.widthMm,
    heightMm: item.heightMm,
    quantity: item.quantity,
    wastePct: item.wastePct,
    processCost: item.processCost,
    priceOverride: item.priceOverride,
  }));

const toMaterials = (items: PackagingMaterialDto[] | undefined): PalletMaterialLike[] =>
  (items ?? []).map((item) => ({
    code: item.code,
    name: item.name,
    densityKgM3: item.densityKgM3,
    pricePerM3: Number(item.unitPrice),
    wastePct: item.wastePct,
    fumigation: item.fumigation,
    color: item.color,
  }));

const numberParam = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;

const numberParamZero = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;

const toDrawingUnitType = (
  value: string,
):
  | 'PALLET'
  | 'CRATE'
  | 'SKID'
  | 'FRAME'
  | 'DIVIDER'
  | 'DUNNAGE'
  | 'STEEL_STRAP'
  | 'EXPAK' =>
  value === 'PALLET'
    ? 'PALLET'
    : value === 'SKID'
      ? 'SKID'
      : value === 'FRAME'
        ? 'FRAME'
        : value === 'DIVIDER'
          ? 'DIVIDER'
          : value === 'DUNNAGE'
            ? 'DUNNAGE'
            : value === 'STEEL_STRAP'
              ? 'STEEL_STRAP'
              : value === 'EXPAK'
                ? 'EXPAK'
                : 'CRATE';

const unitTypeLabel = (value: string): string =>
  PACKAGING_UNIT_TYPE_LABELS[value as PackagingUnitType] ?? value;

// 七节报告（product/包装设计.md R-包装设计-008 / design §5.4）：
// ③ 工况校核为筛查口径，只按单位面积载荷给结论，不替代强度计算；
// ⑥ 检验与运输测试计划、⑦ 标准与依据为固定建议内容，随报告输出。
const ROLE_CONTROL_LABELS: Record<string, string> = {
  topDeck: '板厚 × 铺板数量',
  endDeck: '板厚 × 端板数量',
  stringerBoard: '截面与数量',
  block: '墩块高度与数量',
  bottomDeck: '板厚 × 底板数量',
  stringer: '纵梁截面与数量',
  runner: '滑木截面与数量',
  plywood: '板厚 × 数量',
  spacer: '垫块尺寸与数量',
  panel: '板厚 × 箱板数量',
  frame: '立柱截面与数量',
  batten: '木条截面与数量',
  steelStrap: '钢带宽度 / 道数 / 方向',
  dunnage: '垫木截面与数量',
  custom: '构件尺寸与数量',
};

const entryDirectionLabel = (value: unknown): string => (value === '2' ? '两向' : '四向');

const INSPECTION_PLAN = [
  ['外观与尺寸', '全检：外形尺寸按图纸，允许偏差 ±5 mm；无开裂、缺件、错装', '合格 / 返工'],
  ['构件与五金核对', '按 BOM 核对材料、规格与数量', '与 BOM 一致'],
  ['紧固与钢带', '钢带道数 / 方向 / 扣舌符合图纸；钉接无松动、无露钉', '符合图纸'],
  ['空箱搬运', '叉车或吊装空箱试搬，观察变形与异响', '无异常'],
  ['堆码', '按合同堆码层数静置 24 h，观察变形与沉降（方法参考 GB/T 4996 / ISO 8611）', '无异常变形'],
  ['运输', '按合同做振动或跌落试验；无约定时按实际运输方式确认', '以合同为准'],
] as const;

const STANDARD_BASIS = [
  ['托盘尺寸与公差', 'GB/T 4995'],
  ['托盘试验方法', 'GB/T 4996 / ISO 8611'],
  ['普通木箱', 'GB/T 12464'],
  ['滑木箱', 'GB/T 18925'],
  ['框架木箱', 'GB/T 7284'],
  ['出口木质包装', 'ISPM 15（热处理 / 熏蒸）'],
  ['内置规则与模板', '@mcc/shared 派生规则集（随发布版本）'],
] as const;

export default function PackagingReportPage(): React.ReactElement {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const projectQuery = useQuery({
    queryKey: ['packaging-project', id],
    queryFn: async (): Promise<PackagingProjectDto> => {
      const { data, response } = await api.GET('/api/v1/packaging/projects/{id}', {
        params: { path: { id } },
      });
      if (!response.ok || !data) {
        throw new Error('包装方案加载失败');
      }
      return data;
    },
  });
  const materialsQuery = useQuery({
    queryKey: ['packaging-materials'],
    queryFn: async (): Promise<PackagingMaterialDto[]> => {
      const { data, response } = await api.GET('/api/v1/packaging/materials');
      if (!response.ok || !data) {
        throw new Error('材料目录加载失败');
      }
      return data;
    },
  });

  usePageCrumb([{ title: '打印报告' }]);

  const report = React.useMemo(() => {
    const project = projectQuery.data;
    if (!project) return null;
    const materials = toMaterials(materialsQuery.data);
    const units = project.units.map((unit, index) => {
      const components = toComponents(unit.parts);
      const innerHeightMm = numberParam(unit.params?.innerHeightMm, 900);
      const bottomThicknessMm = numberParam(unit.params?.bottomThicknessMm, 15);
      const baseHeightMm = numberParam(unit.params?.baseHeightMm, 90);
      const panelThicknessMm = numberParamZero(unit.params?.panelThicknessMm, 15);
      const panelCoverage =
        unit.params?.panelCoverage === 'sides' || unit.params?.panelCoverage === 'full'
          ? unit.params.panelCoverage
          : 'none';
      const hasLid = unit.params?.hasLid !== false || panelCoverage === 'full';
      const frameThicknessMm = numberParam(unit.params?.frameThicknessMm, 90);
      const geometry =
        unit.unitType === 'DUNNAGE'
          ? buildDunnageGeometry(
              {
                outerLengthMm: unit.lengthMm,
                outerWidthMm: unit.widthMm,
                outerHeightMm:
                  unit.params?.arrangement === 'cross'
                    ? 2 * numberParam(unit.params?.thicknessMm, 90)
                    : numberParam(unit.params?.thicknessMm, 90),
                arrangement: unit.params?.arrangement === 'cross' ? 'cross' : 'parallel',
              },
              components,
            )
          : unit.unitType === 'DIVIDER'
          ? buildDividerGeometry(
              {
                outerLengthMm: unit.lengthMm,
                outerWidthMm: unit.widthMm,
                layerHeightMm: numberParam(unit.params?.layerHeightMm, 200),
                layerCount: numberParam(unit.params?.layerCount, 1),
                thicknessMm: numberParam(unit.params?.thicknessMm, 8),
              },
              components,
            )
          : unit.unitType === 'FRAME'
          ? buildFrameGeometry(
              {
                outerLengthMm: unit.lengthMm,
                outerWidthMm: unit.widthMm,
                innerHeightMm,
                frameThicknessMm,
                bottomThicknessMm,
                baseHeightMm,
                outerHeightMm:
                  baseHeightMm +
                  bottomThicknessMm +
                  innerHeightMm +
                  frameThicknessMm +
                  (hasLid ? panelThicknessMm : 0),
              },
              components,
            )
          : unit.unitType === 'EXPAK'
          ? buildExpakGeometry(
              {
                boxType: expakBoxTypeOf(unit.templateCode),
                outerLengthMm: unit.lengthMm,
                outerWidthMm: unit.widthMm,
                innerHeightMm,
                lidThicknessMm: numberParam(unit.params?.lidThicknessMm, 12),
                baseThicknessMm: numberParam(unit.params?.baseThicknessMm, 12),
                sideThicknessMm: numberParam(unit.params?.sideThicknessMm, 12),
                endThicknessMm: numberParam(unit.params?.endThicknessMm, 12),
              },
              components,
            )
          : unit.unitType !== 'PALLET'
            ? buildCrateGeometry(
                {
                  outerLengthMm: unit.lengthMm,
                  outerWidthMm: unit.widthMm,
                  innerHeightMm,
                  thicknessMm: numberParam(unit.params?.thicknessMm, 15),
                  bottomThicknessMm,
                  baseHeightMm,
                  frameThicknessMm: numberParamZero(unit.params?.frameThicknessMm, 90),
                },
                components,
              )
            : buildPalletGeometry(
                {
                  lengthMm: unit.lengthMm,
                  widthMm: unit.widthMm,
                  templateType: unit.templateCode as PalletTemplateType,
                },
                components,
              );
      const expakFeatures =
        unit.unitType === 'EXPAK'
          ? expakDefaultFeatures(expakBoxTypeOf(unit.templateCode))
          : undefined;
      const tongueGroove =
        unit.unitType === 'EXPAK'
          ? typeof unit.params?.tongueGroove === 'boolean'
            ? unit.params.tongueGroove
            : (expakFeatures?.tongueGroove ?? false)
          : false;
      const foldSteelEdge =
        unit.unitType === 'EXPAK'
          ? typeof unit.params?.foldSteelEdge === 'boolean'
            ? unit.params.foldSteelEdge
            : (expakFeatures?.foldSteelEdge ?? false)
          : false;
      const steelExtras =
        unit.unitType === 'STEEL_STRAP' || unit.unitType === 'EXPAK'
          ? calcSteelHardwareBom({
              outerLengthMm: unit.lengthMm,
              outerWidthMm: unit.widthMm,
              outerHeightMm: geometry.H,
              innerLengthMm: numberParam(unit.params?.innerLengthMm, unit.lengthMm),
              innerWidthMm: numberParam(unit.params?.innerWidthMm, unit.widthMm),
              innerHeightMm,
              strapCount: numberParamZero(unit.params?.steelStrapCount, 4),
              strapDirection:
                unit.params?.strapDirection === 'both' ? 'both' : 'horizontal',
              tonguePitchMm: numberParamZero(unit.params?.strapTonguePitchMm, 150),
              cornerGuard: unit.params?.steelCornerGuard !== false,
              liftIron: unit.params?.steelLiftIron !== false,
              foldSteel: foldSteelEdge,
            })
          : undefined;
      const bom = calcPalletBom(components, materials, undefined, steelExtras);
      const productionQuantity = Math.max(
        1,
        Math.round(numberParam(unit.params?.productionQuantity, 1)),
      );
      const issues =
        unit.unitType === 'DUNNAGE'
          ? validateDunnageStructure(components, {
              quantity: numberParam(unit.params?.quantity, 3),
              arrangement: unit.params?.arrangement === 'cross' ? 'cross' : 'parallel',
            })
          : unit.unitType === 'DIVIDER'
          ? validateDividerStructure(components, {
              layerCount: numberParam(unit.params?.layerCount, 1),
              lapWidthMm: numberParamZero(unit.params?.lapWidthMm, 30),
              innerLengthMm: numberParam(unit.params?.innerLengthMm, unit.lengthMm),
              innerWidthMm: numberParam(unit.params?.innerWidthMm, unit.widthMm),
            })
          : unit.unitType === 'FRAME'
          ? validateFrameStructure(components, { panelCoverage, hasLid })
          : unit.unitType === 'EXPAK'
            ? validateExpakStructure(components)
            : unit.unitType !== 'PALLET'
              ? validateCrateStructure(components)
              : validatePalletStructure(
                  { widthMm: unit.widthMm, templateType: unit.templateCode as PalletTemplateType },
                  components,
                );
      const steelDetail =
        unit.unitType === 'STEEL_STRAP' || unit.unitType === 'EXPAK'
          ? {
              bandWidthMm: resolveSteelBandWidth({
                outerLengthMm: unit.lengthMm,
                outerWidthMm: unit.widthMm,
                outerHeightMm: geometry.H,
                strapWidthMode:
                  unit.params?.strapWidthMode === 'manual' ? 'manual' : 'auto',
                strapWidthMm: numberParamZero(unit.params?.strapWidthMm, 30),
              }),
              bandPitchMm: numberParamZero(unit.params?.strapTonguePitchMm, 150),
              tongueCount:
                steelExtras?.find((item) => item.name === '扣舌')?.quantity ?? 0,
              bandCount: numberParamZero(unit.params?.steelStrapCount, 4),
              direction:
                unit.params?.strapDirection === 'both' ? ('both' as const) : ('horizontal' as const),
              cornerGuard: unit.params?.steelCornerGuard !== false,
              liftIron: unit.params?.steelLiftIron !== false,
              tongueGroove,
              foldSteelEdge,
              cornerSpecText: steelExtras?.find((item) => item.name.startsWith('护角'))?.spec,
              liftSpecText: steelExtras?.find((item) => item.name === '起吊护铁')?.spec,
            }
          : undefined;
      const sheets = buildUnitDrawingSheets({
        projectCode: project.code,
        projectName: project.name,
        customerName: project.customerName,
        unitName: unit.name,
        unitType: toDrawingUnitType(unit.unitType),
        drawingNo: `${project.code}-U${String(index + 1).padStart(2, '0')}-01`,
        geometry,
        steelDetail,
      });
      const conclusion = evaluatePackagingConclusion({
        unitType: toDrawingUnitType(unit.unitType),
        targetLoadKg: unit.targetLoadKg,
        loadType: unit.loadType === 'concentrated' ? 'concentrated' : 'uniform',
        lengthMm: unit.lengthMm,
        widthMm: unit.widthMm,
        innerLengthMm: numberParam(unit.params?.innerLengthMm, unit.lengthMm),
        innerWidthMm: numberParam(unit.params?.innerWidthMm, unit.widthMm),
        issues,
      });
      return { unit, components, geometry, bom, issues, conclusion, sheets, index, productionQuantity };
    });
    return { project, units, materials };
  }, [projectQuery.data, materialsQuery.data]);

  if (projectQuery.isLoading || materialsQuery.isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">正在生成报告…</div>;
  }
  if (!report) {
    return <div className="p-6 text-sm text-destructive">报告数据加载失败。</div>;
  }
  const { project, units } = report;

  // 打印 / 另存 PDF 为浏览器行为，先记录“用户触发打印”再调用 window.print；失败不阻塞打印。
  const recordPrint = (): void => {
    void api
      .POST('/api/v1/packaging/projects/{id}/print-events', {
        params: { path: { id: project.id } },
      })
      .catch(() => undefined);
  };

  return (
    <div className="min-h-full bg-muted/30 print:bg-white">
      <style>{`@page { size: A4 portrait; margin: 10mm; }`}</style>
      <div className="mx-auto flex w-full max-w-[210mm] flex-col gap-3 p-3 print:max-w-none print:p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Link href={`/admin/packaging-design/${project.id}`} className={buttonVariants({ variant: 'outline' })}>
            返回编辑器
          </Link>
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                recordPrint();
                window.print();
              }}
            >
              <PrinterIcon />
              打印 / 另存 PDF
            </Button>
          </div>
        </div>

        <article className="break-inside-avoid bg-white p-6 text-black shadow-sm print:break-after-page print:p-0 print:shadow-none">
          <header className="border-b border-neutral-300 pb-4">
            <div className="flex items-end justify-between">
              <div>
                <div className="text-xs tracking-[0.3em] text-neutral-500">HEPAIOS</div>
                <h1 className="mt-1 text-2xl font-semibold">包装方案结构图与木材料单</h1>
              </div>
              <div className="text-right text-xs text-neutral-500">
                <div>方案编号：{project.code}</div>
                <div>打印日期：{new Date().toLocaleDateString('zh-CN')}</div>
              </div>
            </div>
          </header>

          <h2 className="mt-5 text-base font-semibold">① 项目摘要</h2>

          <section className="mt-2 grid grid-cols-2 gap-x-8 gap-y-2 text-sm md:grid-cols-4">
            {[
              ['方案名称', project.name],
              ['客户名称', project.customerName || '—'],
              ['负责人', project.ownerName || '—'],
              ['使用范围', project.destination === 'export' ? '出口' : '内销'],
              ['单元数', `${units.length} 个`],
              ['净体积', `${project.totalVolumeM3} m³`],
              ['估算重量', `${project.totalWeightKg} kg`],
            ].map(([label, value]) => (
              <div key={label}>
                <div className="text-xs text-neutral-500">{label}</div>
                <div className="font-medium">{value}</div>
              </div>
            ))}
          </section>

          <section className="mt-5 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
            {[
              ['材料费', `¥${project.materialCost}`],
              ['加工费', `¥${project.processingCost}`],
              ['材料 + 加工', `¥${(Number(project.materialCost) + Number(project.processingCost)).toFixed(2)}`],
              ['构件总数', `${units.reduce((sum, item) => sum + item.components.length, 0)} 项`],
            ].map(([label, value]) => (
              <div key={label} className="rounded border border-neutral-300 px-3 py-2">
                <div className="text-xs text-neutral-500">{label}</div>
                <div className="font-semibold tabular-nums">{value}</div>
              </div>
            ))}
          </section>

          <p className="mt-3 text-xs text-neutral-500">
            以上体积、重量与费用为项目制作合计（单件 × 制作数量）；单元页木材料单保持单件数据。
          </p>
        </article>

        {units.map((item) => (
          <article
            key={item.unit.id}
            className={`break-inside-avoid bg-white p-6 text-black shadow-sm print:p-0 print:shadow-none ${
              item.index > 0 ? 'print:break-before-page' : ''
            }`}
          >
            <header className="flex flex-wrap items-end justify-between gap-2 border-b border-neutral-300 pb-3">
              <div>
                <div className="text-xs text-neutral-500">
                  单元 {String(item.index + 1).padStart(2, '0')} · {unitTypeLabel(item.unit.unitType)}
                </div>
                <h2 className="mt-1 text-xl font-semibold">{item.unit.name}</h2>
              </div>
              <div className="text-right text-xs text-neutral-600">
                <div>
                  外形 {item.geometry.L}×{item.geometry.W}×{item.geometry.H} mm
                </div>
                <div>图号 {item.sheets[0]!.drawingNo}</div>
                <div>制作数量 {item.productionQuantity} 件</div>
              </div>
            </header>

            <h2 className="mt-5 text-base font-semibold">② 结构方案与构件</h2>

            <section
              className={`mt-2 flex flex-wrap items-start justify-between gap-3 rounded border px-4 py-3 ${
                item.conclusion.level === 'excellent'
                  ? 'border-emerald-300 bg-emerald-50'
                  : item.conclusion.level === 'available'
                    ? 'border-amber-300 bg-amber-50'
                    : 'border-red-300 bg-red-50'
              }`}
            >
              <div>
                <div className="text-xs text-neutral-500">综合判定</div>
                <div className="mt-0.5 text-lg font-semibold">
                  {PACKAGING_CONCLUSION_LABELS[item.conclusion.level]}
                </div>
              </div>
              <p className="basis-full text-xs text-neutral-600">
                {item.conclusion.reasons[0] ?? '结构完整，未发现错误级校验。'}
              </p>
            </section>

            <section className="mt-4 space-y-3">
              {item.sheets.map((sheet, sheetIndex) => (
                <div key={sheet.drawingNo} className="break-inside-avoid">
                  {item.sheets.length > 1 ? (
                    <div className="mb-1 text-xs text-neutral-500">
                      图纸 {sheetIndex + 1} / {item.sheets.length} · {sheet.sheetName ?? '总装图'}
                    </div>
                  ) : null}
                  <SheetView sheet={sheet} />
                </div>
              ))}
            </section>

            <section className="mt-5 break-inside-avoid">
              <div className="mb-2 flex items-end justify-between">
                <h3 className="text-sm font-semibold">木材料单</h3>
                <div className="text-xs text-neutral-500">
                  净体积 {item.bom.netVolumeM3.toFixed(5)} m³ · 估算重量 {item.bom.weightKg.toFixed(1)} kg
                </div>
              </div>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-100 text-left">
                    <th className="border border-neutral-300 px-2 py-1.5">构件</th>
                    <th className="border border-neutral-300 px-2 py-1.5">材料</th>
                    <th className="border border-neutral-300 px-2 py-1.5">规格</th>
                    <th className="border border-neutral-300 px-2 py-1.5 text-right">数量</th>
                    <th className="border border-neutral-300 px-2 py-1.5 text-right">净用量</th>
                    <th className="border border-neutral-300 px-2 py-1.5 text-right">净体积 m³</th>
                    <th className="border border-neutral-300 px-2 py-1.5 text-right">采购体积 m³</th>
                    <th className="border border-neutral-300 px-2 py-1.5 text-right">重量 kg</th>
                    <th className="border border-neutral-300 px-2 py-1.5 text-right">材料费</th>
                  </tr>
                </thead>
                <tbody>
                  {item.bom.items.map((line) => (
                    <tr key={`${line.componentIndex}-${line.name}`}>
                      <td className="border border-neutral-300 px-2 py-1.5">{line.name}</td>
                      <td className="border border-neutral-300 px-2 py-1.5">{line.materialName}</td>
                      <td className="border border-neutral-300 px-2 py-1.5">{line.spec}</td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right">{line.quantity}</td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right tabular-nums">
                        {line.usageNet.toFixed(2)} {line.usageUnit}
                      </td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right">{line.netVolumeM3.toFixed(5)}</td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right">{line.grossVolumeM3.toFixed(5)}</td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right">{line.weightKg.toFixed(1)}</td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right">¥{line.materialCost.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-neutral-50 font-semibold">
                    <td className="border border-neutral-300 px-2 py-1.5" colSpan={5}>
                      合计
                    </td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right">{item.bom.netVolumeM3.toFixed(5)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right">{item.bom.grossVolumeM3.toFixed(5)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right">{item.bom.weightKg.toFixed(1)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right">¥{item.bom.materialCost.toFixed(2)}</td>
                  </tr>
                </tfoot>
              </table>
              <div className="mt-2 flex flex-wrap justify-end gap-x-6 gap-y-1 text-xs text-neutral-600">
                <span>加工费合计：¥{item.bom.processCost.toFixed(2)}</span>
                <span>材料 + 加工：¥{(item.bom.materialCost + item.bom.processCost).toFixed(2)}</span>
              </div>
              {item.productionQuantity > 1 ? (
                <div className="mt-2 text-xs text-neutral-600">
                  制作合计（{item.productionQuantity} 件）：净体积{' '}
                  {(item.bom.netVolumeM3 * item.productionQuantity).toFixed(5)} m³ · 重量{' '}
                  {(item.bom.weightKg * item.productionQuantity).toFixed(1)} kg · 材料 + 加工 ¥
                  {((item.bom.materialCost + item.bom.processCost) * item.productionQuantity).toFixed(2)}
                </div>
              ) : null}
              {item.bom.byMaterialKind.length > 0 ? (
                <div className="mt-2 rounded border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                  <span className="font-semibold text-black">材料类型汇总：</span>
                  {item.bom.byMaterialKind.map((group) => (
                    <span key={group.kind} className="mr-4 whitespace-nowrap">
                      {group.label} {group.usageNet.toFixed(2)} {group.usageUnit}
                    </span>
                  ))}
                </div>
              ) : null}
            </section>

            <section className="mt-4 break-inside-avoid rounded border border-neutral-300 px-4 py-3 text-xs text-neutral-600">
              <h3 className="mb-2 text-sm font-semibold text-black">材料与计算边界</h3>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <div>
                  <div className="text-neutral-500">净体积</div>
                  <div className="font-medium tabular-nums">{item.bom.netVolumeM3.toFixed(5)} m³</div>
                </div>
                <div>
                  <div className="text-neutral-500">采购体积</div>
                  <div className="font-medium tabular-nums">{item.bom.grossVolumeM3.toFixed(5)} m³</div>
                </div>
                <div>
                  <div className="text-neutral-500">包装自重</div>
                  <div className="font-medium tabular-nums">{item.bom.weightKg.toFixed(1)} kg</div>
                </div>
                <div>
                  <div className="text-neutral-500">材料 + 加工</div>
                  <div className="font-medium tabular-nums">
                    ¥{(item.bom.materialCost + item.bom.processCost).toFixed(2)}
                  </div>
                </div>
              </div>
              <p className="mt-2">
                目标载荷为货重；包装自重取 BOM 重量；毛重约{' '}
                {item.unit.targetLoadKg === null
                  ? '—'
                  : (item.unit.targetLoadKg + item.bom.weightKg).toFixed(1)}{' '}
                kg（仅展示，不参与分级）。
              </p>
              <p className="mt-1">
                材料净用量按类型计量（实木 m、板材 m²、工程木 m³、五金 / 其他 件）；材料费按材料目录价或项目覆盖价；本报告为筛查级结论，不做强度校核。
              </p>
            </section>

            <section className="mt-5 break-inside-avoid text-xs text-neutral-600">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold text-black">③ 使用工况校核</h2>
                <span className="text-neutral-500">
                  {item.conclusion.areaLoadKgM2 === null
                    ? '可评估工况 0 项'
                    : `可评估工况 1 项 · 通过 ${
                        item.conclusion.areaLoadKgM2 <=
                        PACKAGING_CONCLUSION_THRESHOLDS.availableKgM2
                          ? 1
                          : 0
                      } 项`}
                </span>
              </div>
              <table className="mt-2 w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-100 text-left">
                    <th className="border border-neutral-300 px-2 py-1.5">工况</th>
                    <th className="border border-neutral-300 px-2 py-1.5">筛查口径</th>
                    <th className="border border-neutral-300 px-2 py-1.5">结果</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-neutral-300 px-2 py-1.5">地面静载与堆码</td>
                    <td className="border border-neutral-300 px-2 py-1.5">
                      {item.conclusion.areaLoadKgM2 === null
                        ? '未填写目标载荷，未评估'
                        : `单位面积载荷 ${item.conclusion.areaLoadKgM2.toFixed(1)} kg/m²（阈值 ≤${PACKAGING_CONCLUSION_THRESHOLDS.availableKgM2}）`}
                    </td>
                    <td className="border border-neutral-300 px-2 py-1.5">
                      {item.conclusion.areaLoadKgM2 === null
                        ? '未评估'
                        : item.conclusion.areaLoadKgM2 <=
                            PACKAGING_CONCLUSION_THRESHOLDS.availableKgM2
                          ? '筛查通过'
                          : '需调整'}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-neutral-300 px-2 py-1.5">叉车搬运</td>
                    <td className="border border-neutral-300 px-2 py-1.5">
                      进叉方向 {entryDirectionLabel(item.unit.params?.entryDirection)}；动载未校核
                    </td>
                    <td className="border border-neutral-300 px-2 py-1.5">提示</td>
                  </tr>
                  <tr>
                    <td className="border border-neutral-300 px-2 py-1.5">货架存放</td>
                    <td className="border border-neutral-300 px-2 py-1.5">
                      一期不启用货架梁跨度校核
                    </td>
                    <td className="border border-neutral-300 px-2 py-1.5">未评估</td>
                  </tr>
                  <tr>
                    <td className="border border-neutral-300 px-2 py-1.5">起吊与翻转</td>
                    <td className="border border-neutral-300 px-2 py-1.5">
                      未校核，按实际吊点与包装标识执行
                    </td>
                    <td className="border border-neutral-300 px-2 py-1.5">未评估</td>
                  </tr>
                </tbody>
              </table>
              <p className="mt-1 text-neutral-500">
                目标载荷 {item.unit.targetLoadKg ?? '—'} kg · 底面积{' '}
                {item.conclusion.areaM2.toFixed(2)} m²；未评估工况不计入通过数，本表不做强度校核。
              </p>
            </section>

            <section className="mt-5 break-inside-avoid text-xs text-neutral-600">
              <h2 className="text-base font-semibold text-black">④ 构件能力与控制项</h2>
              <table className="mt-2 w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-100 text-left">
                    <th className="border border-neutral-300 px-2 py-1.5">构件</th>
                    <th className="border border-neutral-300 px-2 py-1.5">类型</th>
                    <th className="border border-neutral-300 px-2 py-1.5">规格</th>
                    <th className="border border-neutral-300 px-2 py-1.5 text-right">数量</th>
                    <th className="border border-neutral-300 px-2 py-1.5">控制项</th>
                  </tr>
                </thead>
                <tbody>
                  {item.components.map((part, partIndex) => (
                    <tr key={`${part.name}-${partIndex}`}>
                      <td className="border border-neutral-300 px-2 py-1.5">{part.name}</td>
                      <td className="border border-neutral-300 px-2 py-1.5">
                        {PALLET_ROLE_LABELS[part.role] ?? part.role}
                      </td>
                      <td className="border border-neutral-300 px-2 py-1.5 tabular-nums">
                        {part.lengthMm}×{part.widthMm}×{part.heightMm} mm
                      </td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right">
                        {part.quantity}
                      </td>
                      <td className="border border-neutral-300 px-2 py-1.5">
                        {ROLE_CONTROL_LABELS[part.role] ?? '构件尺寸与数量'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="mt-2 list-disc pl-5">
                <li>箱板格间抗弯：筛查级，未做截面校核（未评级）。</li>
                <li>钉接节点：缺钉型 / 钉距 / 试验数据（未评级）。</li>
              </ul>
              <p className="mt-1 text-neutral-500">
                控制项对应当前派生构件；手工覆盖以工作台构件表为准。
              </p>
            </section>

            <section className="mt-5 break-inside-avoid text-xs text-neutral-600">
              <h2 className="text-base font-semibold text-black">⑤ 使用边界与整改建议</h2>
              <div className="mt-2 rounded border border-neutral-300 px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <b className="text-sm text-black">
                    结论：{PACKAGING_CONCLUSION_LABELS[item.conclusion.level]}
                  </b>
                  <span className="font-mono tabular-nums">
                    {item.conclusion.areaLoadKgM2 === null
                      ? '单位面积载荷 未评估'
                      : `单位面积载荷 ${item.conclusion.areaLoadKgM2.toFixed(1)} kg/m²`}
                  </span>
                </div>
                {item.conclusion.reasons.length > 0 ? (
                  <ul className="mt-1 list-disc pl-5 leading-relaxed">
                    {item.conclusion.reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                ) : null}
                <p className="mt-1 text-[11px] text-neutral-500">
                  {item.conclusion.disclaimer}
                </p>
              </div>
              <div className="mt-2">
                <div className="font-semibold text-black">基础校验</div>
                {item.issues.length ? (
                  <ul className="list-disc pl-5">
                    {item.issues.map((issue) => (
                      <li
                        key={issue.message}
                        className={issue.level === 'error' ? 'text-red-700' : 'text-amber-700'}
                      >
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>基础结构检查通过。</p>
                )}
              </div>
              <ul className="mt-2 list-disc pl-5">
                {item.unit.loadType === 'concentrated' ? (
                  <li>集中载荷需确认支承位置与局部加固。</li>
                ) : null}
                {project.destination === 'export' ? (
                  <li>出口包装按 ISPM 15 完成热处理或熏蒸，并加施标识。</li>
                ) : null}
                <li>正式生产前结合材料等级、含水率与真实工况确认；筛查结论不替代型式试验。</li>
              </ul>
            </section>

            <section className="mt-5 break-inside-avoid text-xs text-neutral-600">
              <h2 className="text-base font-semibold text-black">⑥ 检验与运输测试计划</h2>
              <table className="mt-2 w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-100 text-left">
                    <th className="border border-neutral-300 px-2 py-1.5">项目</th>
                    <th className="border border-neutral-300 px-2 py-1.5">方法</th>
                    <th className="border border-neutral-300 px-2 py-1.5">判定</th>
                  </tr>
                </thead>
                <tbody>
                  {INSPECTION_PLAN.map(([name, method, criteria]) => (
                    <tr key={name}>
                      <td className="border border-neutral-300 px-2 py-1.5">{name}</td>
                      <td className="border border-neutral-300 px-2 py-1.5">{method}</td>
                      <td className="border border-neutral-300 px-2 py-1.5">{criteria}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 text-neutral-500">
                本计划为建议项，具体项目与判定以合同和有效标准为准；试验不替代方案设计。
              </p>
            </section>

            <section className="mt-5 break-inside-avoid text-xs text-neutral-600">
              <h2 className="text-base font-semibold text-black">⑦ 标准与依据</h2>
              <table className="mt-2 w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-100 text-left">
                    <th className="border border-neutral-300 px-2 py-1.5">类别</th>
                    <th className="border border-neutral-300 px-2 py-1.5">标准 / 来源</th>
                  </tr>
                </thead>
                <tbody>
                  {STANDARD_BASIS.map(([category, basis]) => (
                    <tr key={category}>
                      <td className="border border-neutral-300 px-2 py-1.5">{category}</td>
                      <td className="border border-neutral-300 px-2 py-1.5">{basis}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 text-neutral-500">
                标准按现行有效版本执行；本报告不单独记录知识包版本，以系统发布版本为准。
              </p>
            </section>
          </article>
        ))}

        <article className="break-inside-avoid bg-white p-6 text-xs text-neutral-600 shadow-sm print:p-0 print:shadow-none">
          本报告为筛查级结论，不构成承载认证。正式生产前请结合材料等级、含水率与真实工况确认。
        </article>
      </div>
    </div>
  );
}
