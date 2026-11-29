import { describe, expect, it } from 'vitest';
import { buildUnitDrawingSheets } from './design/drawing';
import { drawingToDxf } from './design/dxf';
import { drawingToSvg, drawingToViewSvg } from './design/svg';
import { buildPalletGeometry } from './design/pallet/geometry';
import { palletTemplateComponents } from './design/pallet/templates';
import { buildCrateGeometry, deriveCrateParts } from './design/crate';
import type { PalletComponentInput } from './design/pallet/schemas';

const geometry = buildPalletGeometry(
  { lengthMm: 1200, widthMm: 800, templateType: 'block' },
  palletTemplateComponents('block', 1200, 800),
);

const sheets = buildUnitDrawingSheets({
  projectCode: 'PD-00001',
  projectName: '出口包装方案',
  customerName: '测试客户',
  unitName: '1200×800 托盘',
  unitType: 'PALLET',
  drawingNo: 'PD-00001-U01-01',
  geometry,
  date: '2026-11-17',
});

describe('图纸模型', () => {
  it('生成 A3 图幅、四个视图与图框标题栏', () => {
    expect(sheets).toHaveLength(1);
    const sheet = sheets[0]!;
    expect(sheet.paper).toEqual({ width: 420, height: 297, size: 'A3' });
    expect(sheet.views.map((view) => view.kind)).toEqual(['top', 'front', 'side', 'iso']);
    expect(sheet.entities.some((entity) => entity.kind === 'rect' && entity.layer === 'FRAME')).toBe(true);
    expect(sheet.entities.some((entity) => entity.kind === 'rect' && entity.layer === 'TITLE')).toBe(true);
    expect(
      sheet.entities.some(
        (entity) => entity.kind === 'text' && entity.text.includes('PD-00001-U01-01'),
      ),
    ).toBe(true);
    expect(sheet.entities.filter((entity) => entity.kind === 'rect').length).toBeGreaterThan(10);
    expect(sheet.entities.some((entity) => entity.kind === 'dimension')).toBe(true);
    expect(sheet.entities.some((entity) => entity.kind === 'polyline')).toBe(true);
  });
});

describe('钢带详图', () => {
  it('钢带箱生成第二张 A3 钢带详图，包含包边 / 扣舌 / 五金说明', () => {
    const steelParams = {
      innerLengthMm: 1200,
      innerWidthMm: 800,
      innerHeightMm: 900,
      thicknessMm: 15,
      bottomThicknessMm: 15,
      baseHeightMm: 90,
      frameThicknessMm: 0,
      steelStrapCount: 4,
      strapWidthMode: 'auto' as const,
      strapDirection: 'horizontal' as const,
    };
    const steelGeometry = buildCrateGeometry(
      {
        outerLengthMm: 1230,
        outerWidthMm: 830,
        innerHeightMm: 900,
        thicknessMm: 15,
        bottomThicknessMm: 15,
        baseHeightMm: 90,
        frameThicknessMm: 0,
      },
      deriveCrateParts(steelParams) as unknown as PalletComponentInput[],
    );
    const steelSheets = buildUnitDrawingSheets({
      projectCode: 'PD-00001',
      projectName: '出口包装方案',
      customerName: '测试客户',
      unitName: '钢带箱 G 型',
      unitType: 'STEEL_STRAP',
      drawingNo: 'PD-00001-U01-01',
      geometry: steelGeometry,
      date: '2026-11-28',
      steelDetail: {
        bandWidthMm: 42,
        bandPitchMm: 150,
        tongueCount: 99,
        bandCount: 4,
        direction: 'horizontal',
        cornerGuard: true,
        liftIron: true,
        cornerSpecText: '40×40×1 mm',
        liftSpecText: '60×40×2 mm',
      },
    });
    expect(steelSheets).toHaveLength(2);
    const detail = steelSheets[1]!;
    expect(detail.drawingNo).toBe('PD-00001-U01-01-02');
    expect(detail.sheetName).toBe('钢带详图');
    expect(detail.views.map((view) => view.label)).toEqual([
      '钢带包边剖面（示意）',
      '扣舌布置',
      '护角 / 起吊护铁位置',
      '说明',
    ]);
    expect(
      detail.entities.some((entity) => entity.kind === 'text' && entity.text.includes('扣舌：99 个')),
    ).toBe(true);
    expect(
      detail.entities.some((entity) => entity.kind === 'text' && entity.text.includes('护角 8 件')),
    ).toBe(true);
    expect(drawingToSvg(detail)).toContain('钢带箱钢带详图');
    expect(drawingToSvg(detail)).toContain('护角 8 件');
    expect(drawingToDxf(detail)).toContain('PD-00001-U01-01-02');
  });

  it('ExPak 详图表达舌槽与折叠钢边，关闭护角 / 吊铁时说明为无', () => {
    const expakSheets = buildUnitDrawingSheets({
      projectCode: 'PD-00002',
      projectName: 'ExPak 方案',
      customerName: '测试客户',
      unitName: 'ExPak-P 套筒箱',
      unitType: 'EXPAK',
      drawingNo: 'PD-00002-U01-01',
      geometry,
      date: '2026-11-29',
      steelDetail: {
        bandWidthMm: 42,
        bandPitchMm: 150,
        tongueCount: 99,
        bandCount: 4,
        direction: 'horizontal',
        cornerGuard: false,
        liftIron: false,
        tongueGroove: true,
        foldSteelEdge: true,
      },
    });
    expect(expakSheets).toHaveLength(2);
    const detail = expakSheets[1]!;
    const hasText = (value: string): boolean =>
      detail.entities.some((entity) => entity.kind === 'text' && entity.text.includes(value));
    expect(hasText('折叠钢边：钢带兼铰链 4 处（45° 切边）')).toBe(true);
    expect(hasText('舌槽：板边舌头均布')).toBe(true);
    expect(hasText('舌槽：有（板边舌头均布）')).toBe(true);
    expect(hasText('折叠钢边：有（4 处铰链）')).toBe(true);
    expect(hasText('护角：无')).toBe(true);
    expect(hasText('起吊护铁：无')).toBe(true);
  });
});

describe('SVG 与 DXF 渲染器', () => {  it('SVG 使用 mm 图幅并包含图元', () => {
    const svg = drawingToSvg(sheets[0]!);
    expect(svg).toContain('viewBox="0 0 420 297"');
    expect(svg).toContain('width="420mm"');
    expect(svg).toContain('PD-00001-U01-01');
    expect(svg).toContain('<rect');
    expect(svg).toContain('<polyline');
  });

  it('按视图 SVG 保留图框标题栏，只输出指定视图', () => {
    const top = drawingToViewSvg(sheets[0]!, 'top');
    expect(top).toContain('viewBox="0 0 420 297"');
    expect(top).toContain('PD-00001-U01-01');
    expect(top).toContain('俯视');
    expect(top).not.toContain('主视');

    const front = drawingToViewSvg(sheets[0]!, 'front');
    expect(front).toContain('主视');
    expect(front).not.toContain('俯视');
  });

  it('DXF R12 包含图层表、实体与 EOF', () => {
    const dxf = drawingToDxf(sheets[0]!);
    expect(dxf).toContain('AC1009');
    expect(dxf).toContain('$INSUNITS');
    expect(dxf).toContain('LAYER');
    expect(dxf).toContain('DASHED');
    expect(dxf).toContain('ENTITIES');
    expect(dxf).toContain('PD-00001-U01-01');
    expect(dxf).toContain('EOF');
    expect((dxf.match(/\nLINE\n/g) ?? []).length).toBeGreaterThan(10);
  });
});
