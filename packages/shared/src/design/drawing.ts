import type { PalletGeometry, PalletPiece } from './pallet/geometry';

// 图纸模型（design/包装设计.md §4.3）：
// 把几何转成「图幅 + 图框 + 视图 + 图层 + 图元」，SVG / DXF / 打印都消费这份模型。
// 坐标单位统一为 mm（纸张坐标），渲染器只负责映射到像素或 DXF 组码。

export type DrawingLayer = 'OUTLINE' | 'HIDDEN' | 'DIM' | 'TEXT' | 'FRAME' | 'TITLE';

export type DrawingEntity =
  | { kind: 'line'; layer: DrawingLayer; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'rect'; layer: DrawingLayer; x: number; y: number; w: number; h: number }
  | { kind: 'polyline'; layer: DrawingLayer; points: Array<[number, number]> }
  | {
      kind: 'text';
      layer: DrawingLayer;
      x: number;
      y: number;
      text: string;
      size: number;
      anchor?: 'start' | 'middle' | 'end';
    }
  | {
      kind: 'dimension';
      layer: DrawingLayer;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      text: string;
      offset: number;
    };

export type DrawingViewKind = 'top' | 'front' | 'side' | 'iso' | 'detail';

export interface DrawingView {
  kind: DrawingViewKind;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
}

export interface DrawingSheet {
  paper: { width: number; height: number; size: 'A3' };
  frame: { x: number; y: number; w: number; h: number };
  titleBlock: { x: number; y: number; w: number; h: number };
  views: DrawingView[];
  entities: DrawingEntity[];
  drawingNo: string;
  scale: number;
  /** 页名：总装图 / 钢带详图；用于屏幕与报告的页签 */
  sheetName?: string;
  meta: {
    projectCode: string;
    projectName: string;
    customerName: string;
    unitName: string;
    unitType: 'PALLET' | 'CRATE' | 'SKID' | 'FRAME' | 'DIVIDER' | 'DUNNAGE' | 'STEEL_STRAP' | 'EXPAK';
    date: string;
  };
}

/** 钢带详图入参：由工作台按同一份钢带参数计算，图纸不重新推导。 */
export interface DrawingSteelDetail {
  bandWidthMm: number;
  bandPitchMm: number;
  tongueCount: number;
  bandCount: number;
  direction: 'horizontal' | 'both';
  cornerGuard: boolean;
  liftIron: boolean;
  /** 舌槽：板边舌头的详图标记 */
  tongueGroove?: boolean;
  /** 折叠钢边：钢带兼铰链 */
  foldSteelEdge?: boolean;
  cornerSpecText?: string;
  liftSpecText?: string;
}

export interface DrawingUnitInput {
  projectCode: string;
  projectName: string;
  customerName: string;
  unitName: string;
  unitType: 'PALLET' | 'CRATE' | 'SKID' | 'FRAME' | 'DIVIDER' | 'DUNNAGE' | 'STEEL_STRAP' | 'EXPAK';
  drawingNo: string;
  geometry: PalletGeometry;
  date?: string;
  /** 钢带箱传入后额外生成第二张 A3 钢带详图 */
  steelDetail?: DrawingSteelDetail;
}

const PAPER = { width: 420, height: 297, size: 'A3' as const };
const FRAME = { x: 10, y: 10, w: 400, h: 277 };
const TITLE_BLOCK = { x: 15, y: 247, w: 390, h: 35 };
const VIEW_W = 180;
const VIEW_H = 100;
const SCALE_DENOMS = [5, 10, 20, 25, 50, 100];

const pickScale = (widthMm: number, heightMm: number, viewW: number, viewH: number): number => {
  const availableW = viewW - 16;
  const availableH = viewH - 16;
  return (
    SCALE_DENOMS.find(
      (denom) => widthMm / denom <= availableW && heightMm / denom <= availableH,
    ) ?? 100
  );
};

const pickScaleByFactor = (factor: number): number =>
  SCALE_DENOMS.find((denom) => 1 / denom <= factor) ?? 100;

const isoPoint = (x: number, y: number, z: number): [number, number] => [
  (x - y) * 0.866,
  (x + y) * 0.5 - z,
];

const pieceFaces = (piece: PalletPiece): Array<Array<[number, number]>> => {
  const x1 = piece.x;
  const y1 = piece.y;
  const z1 = piece.z;
  const x2 = piece.x + piece.l;
  const y2 = piece.y + piece.w;
  const z2 = piece.z + piece.h;
  const top: Array<[number, number]> = [
    isoPoint(x1, y1, z2),
    isoPoint(x2, y1, z2),
    isoPoint(x2, y2, z2),
    isoPoint(x1, y2, z2),
  ];
  const front: Array<[number, number]> = [
    isoPoint(x1, y2, z1),
    isoPoint(x2, y2, z1),
    isoPoint(x2, y2, z2),
    isoPoint(x1, y2, z2),
  ];
  const side: Array<[number, number]> = [
    isoPoint(x2, y1, z1),
    isoPoint(x2, y2, z1),
    isoPoint(x2, y2, z2),
    isoPoint(x2, y1, z2),
  ];
  return [top, front, side];
};

const text = (
  layer: DrawingLayer,
  x: number,
  y: number,
  value: string,
  size: number,
  anchor?: 'start' | 'middle' | 'end',
): DrawingEntity => ({ kind: 'text', layer, x, y, text: value, size, anchor });

interface SheetChromeInput {
  projectCode: string;
  customerName: string;
  unitName: string;
  drawingNo: string;
  date: string;
  title: string;
  scale: number;
}

/** A3 图框、标题栏与通用说明；总装与详图共用，避免两套标题栏口径。 */
const buildSheetChrome = (input: SheetChromeInput): DrawingEntity[] => {
  const entities: DrawingEntity[] = [];
  entities.push({ kind: 'rect', layer: 'FRAME', x: FRAME.x, y: FRAME.y, w: FRAME.w, h: FRAME.h });
  entities.push({
    kind: 'rect',
    layer: 'TITLE',
    x: TITLE_BLOCK.x,
    y: TITLE_BLOCK.y,
    w: TITLE_BLOCK.w,
    h: TITLE_BLOCK.h,
  });
  entities.push({
    kind: 'line',
    layer: 'TITLE',
    x1: TITLE_BLOCK.x,
    y1: TITLE_BLOCK.y + 13,
    x2: TITLE_BLOCK.x + TITLE_BLOCK.w,
    y2: TITLE_BLOCK.y + 13,
  });
  entities.push({
    kind: 'line',
    layer: 'TITLE',
    x1: TITLE_BLOCK.x,
    y1: TITLE_BLOCK.y + 24,
    x2: TITLE_BLOCK.x + TITLE_BLOCK.w,
    y2: TITLE_BLOCK.y + 24,
  });
  entities.push({
    kind: 'line',
    layer: 'TITLE',
    x1: TITLE_BLOCK.x + 250,
    y1: TITLE_BLOCK.y + 13,
    x2: TITLE_BLOCK.x + 250,
    y2: TITLE_BLOCK.y + TITLE_BLOCK.h,
  });
  entities.push({
    kind: 'line',
    layer: 'TITLE',
    x1: TITLE_BLOCK.x + 330,
    y1: TITLE_BLOCK.y + 13,
    x2: TITLE_BLOCK.x + 330,
    y2: TITLE_BLOCK.y + TITLE_BLOCK.h,
  });
  entities.push(text('TITLE', TITLE_BLOCK.x + 5, TITLE_BLOCK.y + 8, input.title, 5));
  entities.push(text('TITLE', TITLE_BLOCK.x + 5, TITLE_BLOCK.y + 20, `方案 ${input.projectCode}`, 3));
  entities.push(text('TITLE', TITLE_BLOCK.x + 255, TITLE_BLOCK.y + 20, `图号 ${input.drawingNo}`, 3));
  entities.push(text('TITLE', TITLE_BLOCK.x + 335, TITLE_BLOCK.y + 20, `比例 1:${input.scale}`, 3));
  entities.push(text('TITLE', TITLE_BLOCK.x + 5, TITLE_BLOCK.y + 31, `客户 ${input.customerName || '—'}`, 3));
  entities.push(text('TITLE', TITLE_BLOCK.x + 255, TITLE_BLOCK.y + 31, `单元 ${input.unitName}`, 3));
  entities.push(text('TITLE', TITLE_BLOCK.x + 335, TITLE_BLOCK.y + 8, input.date, 3));

  entities.push(text('TEXT', 15, 236, '单位：mm', 2.5));
  entities.push(text('TEXT', 55, 236, '未注公差按 GB/T 1804-m', 2.5));
  entities.push(text('TEXT', 15, 242, '本图用于方案沟通与备料参考，不构成承载认证。', 2.5));
  return entities;
};

export function buildUnitDrawingSheets(input: DrawingUnitInput): DrawingSheet[] {
  const { geometry } = input;
  const views: DrawingView[] = [];
  const date = input.date ?? new Date().toISOString().slice(0, 10);
  const mainScale = pickScale(geometry.L, geometry.W, VIEW_W, VIEW_H);
  const entities = buildSheetChrome({
    projectCode: input.projectCode,
    customerName: input.customerName,
    unitName: input.unitName,
    drawingNo: input.drawingNo,
    date,
    title: '包装方案结构图',
    scale: mainScale,
  });

  // 俯视 / 主视 / 侧视 / 轴测，2×2 布局
  const topView: DrawingView = { kind: 'top', label: '俯视', x: 15, y: 18, w: VIEW_W, h: VIEW_H, scale: mainScale };
  const frontView: DrawingView = { kind: 'front', label: '主视', x: 205, y: 18, w: VIEW_W, h: VIEW_H, scale: pickScale(geometry.L, geometry.H, VIEW_W, VIEW_H) };
  const sideView: DrawingView = { kind: 'side', label: '侧视', x: 15, y: 128, w: VIEW_W, h: VIEW_H, scale: pickScale(geometry.W, geometry.H, VIEW_W, VIEW_H) };

  const isoPoints = geometry.pieces.flatMap((piece) => pieceFaces(piece).flat());
  const isoMinX = Math.min(...isoPoints.map(([u]) => u));
  const isoMaxX = Math.max(...isoPoints.map(([u]) => u));
  const isoMinY = Math.min(...isoPoints.map(([, v]) => v));
  const isoMaxY = Math.max(...isoPoints.map(([, v]) => v));
  const isoWidth = Math.max(1, isoMaxX - isoMinX);
  const isoHeight = Math.max(1, isoMaxY - isoMinY);
  const isoFactor = Math.min((VIEW_W - 16) / isoWidth, (VIEW_H - 16) / isoHeight);
  const isoView: DrawingView = { kind: 'iso', label: '轴测', x: 205, y: 128, w: VIEW_W, h: VIEW_H, scale: pickScaleByFactor(isoFactor) };

  views.push(topView, frontView, sideView, isoView);

  const topWidth = geometry.L / topView.scale;
  const topHeight = geometry.W / topView.scale;
  const topOriginX = topView.x + (topView.w - topWidth) / 2;
  const topOriginY = topView.y + (topView.h - topHeight) / 2;
  for (const piece of geometry.pieces) {
    entities.push({
      kind: 'rect',
      layer: 'OUTLINE',
      x: topOriginX + piece.x / topView.scale,
      y: topOriginY + piece.y / topView.scale,
      w: piece.l / topView.scale,
      h: piece.w / topView.scale,
    });
  }
  entities.push(text('TEXT', topView.x + topView.w / 2, topView.y + topView.h + 5, topView.label, 3.5, 'middle'));
  entities.push({
    kind: 'dimension',
    layer: 'DIM',
    x1: topOriginX,
    y1: topOriginY + topHeight + 4,
    x2: topOriginX + topWidth,
    y2: topOriginY + topHeight + 4,
    text: `${geometry.L} mm`,
    offset: 2,
  });

  const frontWidth = geometry.L / frontView.scale;
  const frontHeight = geometry.H / frontView.scale;
  const frontOriginX = frontView.x + (frontView.w - frontWidth) / 2;
  const frontOriginY = frontView.y + (frontView.h - frontHeight) / 2;
  for (const piece of geometry.pieces) {
    entities.push({
      kind: 'rect',
      layer: 'OUTLINE',
      x: frontOriginX + piece.x / frontView.scale,
      y: frontOriginY + (geometry.H - piece.z - piece.h) / frontView.scale,
      w: piece.l / frontView.scale,
      h: piece.h / frontView.scale,
    });
  }
  entities.push(text('TEXT', frontView.x + frontView.w / 2, frontView.y + frontView.h + 5, frontView.label, 3.5, 'middle'));
  entities.push({
    kind: 'dimension',
    layer: 'DIM',
    x1: frontOriginX + frontWidth + 4,
    y1: frontOriginY,
    x2: frontOriginX + frontWidth + 4,
    y2: frontOriginY + frontHeight,
    text: `${geometry.H} mm`,
    offset: 2,
  });

  const sideWidth = geometry.W / sideView.scale;
  const sideHeight = geometry.H / sideView.scale;
  const sideOriginX = sideView.x + (sideView.w - sideWidth) / 2;
  const sideOriginY = sideView.y + (sideView.h - sideHeight) / 2;
  for (const piece of geometry.pieces) {
    entities.push({
      kind: 'rect',
      layer: 'OUTLINE',
      x: sideOriginX + piece.y / sideView.scale,
      y: sideOriginY + (geometry.H - piece.z - piece.h) / sideView.scale,
      w: piece.w / sideView.scale,
      h: piece.h / sideView.scale,
    });
  }
  entities.push(text('TEXT', sideView.x + sideView.w / 2, sideView.y + sideView.h + 5, sideView.label, 3.5, 'middle'));
  entities.push({
    kind: 'dimension',
    layer: 'DIM',
    x1: sideOriginX + sideWidth + 4,
    y1: sideOriginY,
    x2: sideOriginX + sideWidth + 4,
    y2: sideOriginY + sideHeight,
    text: `${geometry.H} mm`,
    offset: 2,
  });

  const isoScale = isoView.scale;
  const isoOriginX = isoView.x + (isoView.w - isoWidth / isoScale) / 2 - isoMinX / isoScale;
  const isoOriginY = isoView.y + (isoView.h - isoHeight / isoScale) / 2 - isoMinY / isoScale;
  for (const piece of geometry.pieces.slice().sort((a, b) => a.z + a.x + a.y - (b.z + b.x + b.y))) {
    for (const face of pieceFaces(piece)) {
      entities.push({
        kind: 'polyline',
        layer: 'OUTLINE',
        points: face.map(([u, v]) => [isoOriginX + u / isoScale, isoOriginY + v / isoScale]),
      });
    }
  }
  entities.push(text('TEXT', isoView.x + isoView.w / 2, isoView.y + isoView.h + 5, isoView.label, 3.5, 'middle'));

  const sheets: DrawingSheet[] = [
    {
      paper: PAPER,
      frame: FRAME,
      titleBlock: TITLE_BLOCK,
      views,
      entities,
      drawingNo: input.drawingNo,
      scale: topView.scale,
      sheetName: '总装图',
      meta: {
        projectCode: input.projectCode,
        projectName: input.projectName,
        customerName: input.customerName,
        unitName: input.unitName,
        unitType: input.unitType,
        date,
      },
    },
  ];
  if ((input.unitType === 'STEEL_STRAP' || input.unitType === 'EXPAK') && input.steelDetail) {
    sheets.push(buildSteelDetailSheet(input, input.steelDetail, date));
  }
  return sheets;
}

/** 钢带箱第二张 A3：包边剖面、扣舌布置、护角 / 吊铁位置与五金说明。 */
function buildSteelDetailSheet(
  input: DrawingUnitInput,
  detail: DrawingSteelDetail,
  date: string,
): DrawingSheet {
  const { geometry } = input;
  const entities = buildSheetChrome({
    projectCode: input.projectCode,
    customerName: input.customerName,
    unitName: `${input.unitName} · 钢带详图`,
    drawingNo: `${input.drawingNo}-02`,
    date,
    title: '钢带箱钢带详图',
    scale: 1,
  });
  const views: DrawingView[] = [];
  const viewA: DrawingView = {
    kind: 'detail',
    label: '钢带包边剖面（示意）',
    x: 15,
    y: 18,
    w: VIEW_W,
    h: VIEW_H,
    scale: 1,
  };
  const viewB: DrawingView = {
    kind: 'detail',
    label: '扣舌布置',
    x: 205,
    y: 18,
    w: VIEW_W,
    h: VIEW_H,
    scale: pickScale(geometry.L, geometry.H, VIEW_W, VIEW_H),
  };
  const viewC: DrawingView = {
    kind: 'detail',
    label: '护角 / 起吊护铁位置',
    x: 15,
    y: 128,
    w: VIEW_W,
    h: VIEW_H,
    scale: pickScale(geometry.L, geometry.W, VIEW_W, VIEW_H),
  };
  const viewD: DrawingView = {
    kind: 'detail',
    label: '说明',
    x: 205,
    y: 128,
    w: VIEW_W,
    h: VIEW_H,
    scale: 1,
  };
  views.push(viewA, viewB, viewC, viewD);

  // A. 包边剖面：两块板 + L 型钢带示意
  const pad = 4;
  entities.push({ kind: 'rect', layer: 'OUTLINE', x: viewA.x + 55, y: viewA.y + 25, w: 15, h: 50 });
  entities.push({ kind: 'rect', layer: 'OUTLINE', x: viewA.x + 25, y: viewA.y + 75, w: 45, h: 15 });
  entities.push({ kind: 'rect', layer: 'OUTLINE', x: viewA.x + 70, y: viewA.y + 25, w: 3, h: 50 });
  entities.push({ kind: 'rect', layer: 'OUTLINE', x: viewA.x + 70, y: viewA.y + 72, w: 45, h: 3 });
  const bandLeg = Math.min(60, Math.max(12, detail.bandWidthMm));
  entities.push({
    kind: 'dimension',
    layer: 'DIM',
    x1: viewA.x + 70,
    y1: viewA.y + 92,
    x2: viewA.x + 70 + bandLeg,
    y2: viewA.y + 92,
    text: `带宽 ${detail.bandWidthMm} mm`,
    offset: 2,
  });
  entities.push(text('TEXT', viewA.x + 20, viewA.y + 20, 'L 型包边：贴面翼 + 包边翼', 3));
  entities.push(text('TEXT', viewA.x + 20, viewA.y + 15, `钢带 ${detail.bandCount} 道`, 3));
  if (detail.foldSteelEdge) {
    entities.push(text('TEXT', viewA.x + 20, viewA.y + 10, '折叠钢边：钢带兼铰链 4 处（45° 切边）', 3));
  }
  entities.push(text('TEXT', viewA.x + viewA.w / 2, viewA.y + viewA.h + 5, viewA.label, 3.5, 'middle'));

  // B. 扣舌布置：正视外框 + 竖向钢带 + 扣舌标记
  const bandScale = viewB.scale;
  const boxW = geometry.L / bandScale;
  const boxH = geometry.H / bandScale;
  const ox = viewB.x + (viewB.w - boxW) / 2;
  const oy = viewB.y + (viewB.h - boxH) / 2;
  entities.push({ kind: 'rect', layer: 'OUTLINE', x: ox, y: oy, w: boxW, h: boxH });
  const frontBands = geometry.pieces
    .filter((piece) => piece.role === 'steelStrap' && piece.label.includes('前竖带'))
    .sort((left, right) => left.x - right.x);
  frontBands.forEach((piece) => {
    const x = ox + piece.x / bandScale;
    const w = Math.max(1, piece.l / bandScale);
    entities.push({ kind: 'rect', layer: 'OUTLINE', x, y: oy, w, h: boxH });
    const ticks = Math.min(12, Math.max(1, Math.floor(geometry.H / detail.bandPitchMm) - 1));
    for (let i = 1; i <= ticks; i += 1) {
      const y = oy + (i * detail.bandPitchMm) / bandScale;
      if (y > oy + boxH) break;
      entities.push({
        kind: 'line',
        layer: 'DIM',
        x1: x - pad / 2,
        y1: y,
        x2: x + w + pad / 2,
        y2: y,
      });
    }
  });
  if (detail.tongueGroove) {
    const tongueMarks = 5;
    for (let i = 1; i < tongueMarks; i += 1) {
      const x = ox + (boxW * i) / tongueMarks - 2;
      entities.push({ kind: 'rect', layer: 'OUTLINE', x, y: oy - 2, w: 4, h: 2 });
      entities.push({ kind: 'rect', layer: 'OUTLINE', x, y: oy + boxH, w: 4, h: 2 });
    }
    entities.push(text('TEXT', ox + 2, oy - 4, '舌槽：板边舌头均布', 2.5));
  }
  entities.push({
    kind: 'dimension',
    layer: 'DIM',
    x1: ox,
    y1: oy + boxH + 6,
    x2: ox + detail.bandPitchMm / bandScale,
    y2: oy + boxH + 6,
    text: `间距 ${detail.bandPitchMm} mm`,
    offset: 2,
  });
  entities.push(text('TEXT', viewB.x + viewB.w / 2, viewB.y + viewB.h + 5, viewB.label, 3.5, 'middle'));

  // C. 护角 / 吊铁位置：顶视外框 + 四角标记 + 底部吊铁
  const topScale = viewC.scale;
  const topW = geometry.L / topScale;
  const topH = geometry.W / topScale;
  const cx = viewC.x + (viewC.w - topW) / 2;
  const cy = viewC.y + (viewC.h - topH) / 2;
  entities.push({ kind: 'rect', layer: 'OUTLINE', x: cx, y: cy, w: topW, h: topH });
  if (detail.cornerGuard) {
    const leg = 8;
    const corners: Array<[number, number, number, number]> = [
      [cx, cy, 1, 1],
      [cx + topW, cy, -1, 1],
      [cx, cy + topH, 1, -1],
      [cx + topW, cy + topH, -1, -1],
    ];
    corners.forEach(([x0, y0, sx, sy]) => {
      entities.push({
        kind: 'polyline',
        layer: 'OUTLINE',
        points: [
          [x0 + sx * leg, y0],
          [x0, y0],
          [x0, y0 + sy * leg],
        ],
      });
    });
    entities.push(text('TEXT', viewC.x + 8, viewC.y + 12, '护角 8 件（上下各 4）', 3));
  } else {
    entities.push(text('TEXT', viewC.x + 8, viewC.y + 12, '护角：无', 3));
  }
  if (detail.liftIron) {
    for (let i = 0; i < 4; i += 1) {
      const x = cx + (topW * (i + 0.5)) / 4 - 5;
      entities.push({ kind: 'rect', layer: 'OUTLINE', x, y: cy + 3, w: 10, h: 3 });
    }
    entities.push(text('TEXT', viewC.x + 8, viewC.y + 20, '起吊护铁 4 件（底边）', 3));
  } else {
    entities.push(text('TEXT', viewC.x + 8, viewC.y + 20, '起吊护铁：无', 3));
  }
  entities.push(text('TEXT', viewC.x + viewC.w / 2, viewC.y + viewC.h + 5, viewC.label, 3.5, 'middle'));

  // D. 说明
  const notes = [
    `钢带：${detail.bandCount} 道 · ${detail.direction === 'both' ? '纵横' : '横向'}`,
    `带宽：${detail.bandWidthMm} mm（L 型包边）`,
    `扣舌：${detail.tongueCount} 个 · 间距 ${detail.bandPitchMm} mm`,
    detail.cornerGuard
      ? `护角：8 件${detail.cornerSpecText ? ` · ${detail.cornerSpecText}` : ''}`
      : '护角：无',
    detail.liftIron
      ? `起吊护铁：4 件${detail.liftSpecText ? ` · ${detail.liftSpecText}` : ''}`
      : '起吊护铁：无',
    detail.tongueGroove ? '舌槽：有（板边舌头均布）' : '舌槽：无',
    detail.foldSteelEdge ? '折叠钢边：有（4 处铰链）' : '折叠钢边：无',
    '说明：详图用于备料与装配参考，',
    '不构成承载认证。',
  ];
  notes.forEach((line, index) => {
    entities.push(text('TEXT', viewD.x + 8, viewD.y + 14 + index * 10, line, 3));
  });
  entities.push(text('TEXT', viewD.x + viewD.w / 2, viewD.y + viewD.h + 5, viewD.label, 3.5, 'middle'));

  return {
    paper: PAPER,
    frame: FRAME,
    titleBlock: TITLE_BLOCK,
    views,
    entities,
    drawingNo: `${input.drawingNo}-02`,
    scale: 1,
    sheetName: '钢带详图',
    meta: {
      projectCode: input.projectCode,
      projectName: input.projectName,
      customerName: input.customerName,
      unitName: input.unitName,
      unitType: input.unitType,
      date,
    },
  };
}
