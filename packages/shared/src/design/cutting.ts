import type { PalletComponentInput } from './pallet/schemas';
import { materialKindOfCode } from './pallet/bom';

// 开料排版（product/包装设计.md R-包装设计-011 / design §5.3）：
// 实木 / 工程木按长度套裁，板材按原板 2D 排样；纯函数，工作台 / CSV / DXF 共用。

export interface CuttingSettings {
  stockLengthMm: number;
  kerfMm: number;
  sheetLengthMm: number;
  sheetWidthMm: number;
  sheetKerfMm: number;
}

export const DEFAULT_CUTTING_SETTINGS: CuttingSettings = {
  stockLengthMm: 4000,
  kerfMm: 3,
  sheetLengthMm: 2440,
  sheetWidthMm: 1220,
  sheetKerfMm: 3,
};

const round = (value: number, digits = 0): number => {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
};

const clampNumber = (value: unknown, min: number, max: number, fallback: number): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
};

export function normalizeCuttingSettings(settings?: Partial<CuttingSettings> | null): CuttingSettings {
  return {
    stockLengthMm: clampNumber(settings?.stockLengthMm, 500, 12000, DEFAULT_CUTTING_SETTINGS.stockLengthMm),
    kerfMm: clampNumber(settings?.kerfMm, 0, 30, DEFAULT_CUTTING_SETTINGS.kerfMm),
    sheetLengthMm: clampNumber(settings?.sheetLengthMm, 300, 6000, DEFAULT_CUTTING_SETTINGS.sheetLengthMm),
    sheetWidthMm: clampNumber(settings?.sheetWidthMm, 300, 3000, DEFAULT_CUTTING_SETTINGS.sheetWidthMm),
    sheetKerfMm: clampNumber(settings?.sheetKerfMm, 0, 30, DEFAULT_CUTTING_SETTINGS.sheetKerfMm),
  };
}

export interface CutWoodPiece {
  name: string;
  lengthMm: number;
}

export interface CutWoodBar {
  spec: string;
  index: number;
  pieces: CutWoodPiece[];
  usedMm: number;
  stockMm: number;
  offcutMm: number;
  utilization: number | null;
  error: boolean;
  suggestion: string;
  combo: string;
}

export interface CutPanelItem {
  name: string;
  x: number;
  y: number;
  widthMm: number;
  heightMm: number;
  rotated: boolean;
  regKey: string;
  copy: number;
  tileIndex: number;
  tileCount: number;
}

export interface CutPanelCrossCuts {
  y: number;
  heightMm: number;
  cuts: number[];
}

export interface CutPanelSheet {
  thicknessMm: number;
  index: number;
  items: CutPanelItem[];
  ripCuts: number[];
  crossCuts: CutPanelCrossCuts[];
  usedAreaMm2: number;
  sheetAreaMm2: number;
  utilization: number;
  sheetLengthMm: number;
  sheetWidthMm: number;
}

export interface CutRegisterTile {
  sheetIndex: number;
  copy: number;
  tileIndex: number;
  x: number;
  y: number;
  widthMm: number;
  heightMm: number;
  rotated: boolean;
}

export interface CutRegister {
  regKey: string;
  name: string;
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  splitN: number;
  splitM: number;
  count: number;
  tileLengthMm: number;
  tileWidthMm: number;
  quantity: number;
  tiles: CutRegisterTile[];
}

export interface CuttingPlan {
  settings: CuttingSettings;
  wood: CutWoodBar[];
  panels: CutPanelSheet[];
  registers: CutRegister[];
  splitAlerts: string[];
  sheetCount: number;
  sheetUtilization: number;
}

const woodComboText = (pieces: CutWoodPiece[]): string => {
  const counts = new Map<number, number>();
  for (const piece of pieces) {
    const key = round(piece.lengthMm);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([length, quantity]) => (quantity > 1 ? `${quantity}×` : '') + length)
    .join(' + ');
};

export interface PanelSplitPlan {
  n: number;
  m: number;
  tileLengthMm: number;
  tileWidthMm: number;
  tiles: Array<{ lengthMm: number; widthMm: number }>;
}

/** 超原板按最少块数拆分；优先整宽，减少拼缝。 */
export function planPanelSplit(
  lengthMm: number,
  widthMm: number,
  sheetLengthMm: number,
  sheetWidthMm: number,
): PanelSplitPlan {
  const eps = 0.01;
  if (
    (lengthMm <= sheetLengthMm + eps && widthMm <= sheetWidthMm + eps) ||
    (lengthMm <= sheetWidthMm + eps && widthMm <= sheetLengthMm + eps)
  ) {
    return {
      n: 1,
      m: 1,
      tileLengthMm: round(lengthMm, 1),
      tileWidthMm: round(widthMm, 1),
      tiles: [{ lengthMm, widthMm }],
    };
  }
  let best: { n: number; m: number; score: number; tileLengthMm: number; tileWidthMm: number } | null = null;
  for (let n = 1; n <= 12; n += 1) {
    for (let m = 1; m <= 12; m += 1) {
      const tileLengthMm = lengthMm / n;
      const tileWidthMm = widthMm / m;
      const direct = tileLengthMm <= sheetLengthMm + eps && tileWidthMm <= sheetWidthMm + eps;
      const rotated = tileLengthMm <= sheetWidthMm + eps && tileWidthMm <= sheetLengthMm + eps;
      if (!direct && !rotated) continue;
      const score = n * m * 100 + (m - 1) * 8 + Math.abs(n - m) * 0.5 + (direct ? 0 : 2);
      if (!best || score < best.score) {
        best = { n, m, score, tileLengthMm: round(tileLengthMm, 1), tileWidthMm: round(tileWidthMm, 1) };
      }
    }
  }
  if (!best) {
    return {
      n: 1,
      m: 1,
      tileLengthMm: round(lengthMm, 1),
      tileWidthMm: round(widthMm, 1),
      tiles: [{ lengthMm, widthMm }],
    };
  }
  const tiles: Array<{ lengthMm: number; widthMm: number }> = [];
  for (let i = 0; i < best.n; i += 1) {
    for (let j = 0; j < best.m; j += 1) {
      tiles.push({
        lengthMm: best.n > 1 ? round(lengthMm / best.n, 1) : lengthMm,
        widthMm: best.m > 1 ? round(widthMm / best.m, 1) : widthMm,
      });
    }
  }
  return {
    n: best.n,
    m: best.m,
    tileLengthMm: best.tileLengthMm,
    tileWidthMm: best.tileWidthMm,
    tiles,
  };
}

interface PackItem {
  name: string;
  lengthMm: number;
  widthMm: number;
  regKey: string;
  copy: number;
  tileIndex: number;
  tileCount: number;
}

interface Shelf {
  y: number;
  heightMm: number;
  x: number;
  items: CutPanelItem[];
}

interface PackedSheet {
  shelves: Shelf[];
  items: CutPanelItem[];
  ripCuts: number[];
  crossCuts: CutPanelCrossCuts[];
}

interface PackCandidate {
  shelf: Shelf | null;
  widthMm: number;
  heightMm: number;
  rotated: boolean;
  x: number;
  y: number;
  score: number;
}

/** 货架式排样：按行放置，允许 90° 旋转；生成纵切 / 横切刀路。 */
function packPanelSheets(
  items: PackItem[],
  sheetWidthMm: number,
  sheetLengthMm: number,
  kerfMm: number,
): PackedSheet[] {
  const sheets: PackedSheet[] = [];
  const eps = 0.01;

  const candidateFor = (sheet: PackedSheet, item: PackItem): PackCandidate | null => {
    let best: PackCandidate | null = null;
    const orientations: Array<[number, number, boolean]> = [
      [item.lengthMm, item.widthMm, false],
      [item.widthMm, item.lengthMm, true],
    ];
    sheet.shelves.forEach((shelf) => {
      orientations.forEach(([widthMm, heightMm, rotated]) => {
        if (!(widthMm > 0) || !(heightMm > 0) || widthMm > sheetWidthMm + eps || heightMm > shelf.heightMm + eps) return;
        const pad = shelf.items.length > 0 ? kerfMm : 0;
        if (shelf.x + pad + widthMm > sheetWidthMm + eps) return;
        const score = (shelf.heightMm - heightMm) * 2 + (sheetWidthMm - shelf.x - pad - widthMm) + (rotated ? 0.5 : 0);
        if (!best || score < best.score) {
          best = { shelf, widthMm, heightMm, rotated, x: shelf.x + pad, y: shelf.y, score };
        }
      });
    });
    if (best) return best;
    const last = sheet.shelves[sheet.shelves.length - 1];
    const y = last ? last.y + last.heightMm + kerfMm : 0;
    orientations.forEach(([widthMm, heightMm, rotated]) => {
      if (!(widthMm > 0) || !(heightMm > 0) || widthMm > sheetWidthMm + eps || y + heightMm > sheetLengthMm + eps) return;
      const score = sheetWidthMm - widthMm + (rotated ? 1 : 0);
      if (!best || score < best.score) {
        best = { shelf: null, widthMm, heightMm, rotated, x: 0, y, score };
      }
    });
    return best;
  };

  const place = (sheet: PackedSheet, item: PackItem, candidate: PackCandidate) => {
    let shelf = candidate.shelf;
    if (!shelf) {
      shelf = { y: candidate.y, heightMm: candidate.heightMm, x: 0, items: [] };
      sheet.shelves.push(shelf);
    }
    const placement: CutPanelItem = {
      name: item.name,
      x: candidate.x,
      y: candidate.y,
      widthMm: candidate.widthMm,
      heightMm: candidate.heightMm,
      rotated: candidate.rotated,
      regKey: item.regKey,
      copy: item.copy,
      tileIndex: item.tileIndex,
      tileCount: item.tileCount,
    };
    shelf.items.push(placement);
    sheet.items.push(placement);
    shelf.x = candidate.x + candidate.widthMm + kerfMm;
    shelf.heightMm = Math.max(shelf.heightMm, candidate.heightMm);
  };

  items
    .slice()
    .sort(
      (a, b) =>
        Math.max(b.lengthMm, b.widthMm) - Math.max(a.lengthMm, a.widthMm) ||
        b.lengthMm * b.widthMm - a.lengthMm * a.widthMm,
    )
    .forEach((item) => {
      for (const sheet of sheets) {
        const candidate = candidateFor(sheet, item);
        if (candidate) {
          place(sheet, item, candidate);
          return;
        }
      }
      const sheet: PackedSheet = { shelves: [], items: [], ripCuts: [], crossCuts: [] };
      sheets.push(sheet);
      const candidate = candidateFor(sheet, item);
      if (candidate) place(sheet, item, candidate);
    });

  sheets.forEach((sheet) => {
    sheet.ripCuts = sheet.shelves.slice(1).map((shelf) => round(shelf.y - kerfMm / 2, 1));
    sheet.crossCuts = sheet.shelves
      .map((shelf) => ({
        y: shelf.y,
        heightMm: shelf.heightMm,
        cuts: shelf.items.slice(1).map((item) => round(item.x - kerfMm / 2, 1)),
      }))
      .filter((group) => group.cuts.length > 0);
  });
  return sheets;
}

export function buildCuttingPlan(
  parts: PalletComponentInput[],
  settings?: Partial<CuttingSettings> | null,
): CuttingPlan {
  const normalized = normalizeCuttingSettings(settings);
  const woodGroups = new Map<string, CutWoodPiece[]>();
  const panelParts: Array<{ name: string; thicknessMm: number; lengthMm: number; widthMm: number }> = [];

  for (const part of parts) {
    const quantity = Math.max(0, Math.round(part.quantity));
    if (quantity <= 0) continue;
    const kind = materialKindOfCode(part.materialCode);
    if (kind === 'solid' || kind === 'engineered') {
      const spec = `${part.widthMm}×${part.heightMm}`;
      const list = woodGroups.get(spec) ?? [];
      for (let index = 0; index < quantity; index += 1) {
        list.push({ name: part.name, lengthMm: part.lengthMm });
      }
      woodGroups.set(spec, list);
    } else if (kind === 'panel') {
      for (let index = 0; index < quantity; index += 1) {
        panelParts.push({
          name: part.name,
          thicknessMm: part.heightMm,
          lengthMm: part.lengthMm,
          widthMm: part.widthMm,
        });
      }
    }
  }

  const wood: CutWoodBar[] = [];
  woodGroups.forEach((pieces, spec) => {
    const bars: Array<{ pieces: CutWoodPiece[]; usedMm: number; error?: boolean; suggestion?: string }> = [];
    pieces
      .filter((piece) => piece.lengthMm > 0)
      .sort((a, b) => b.lengthMm - a.lengthMm)
      .forEach((piece) => {
        if (piece.lengthMm > normalized.stockLengthMm) {
          const segments = Math.max(2, Math.ceil(piece.lengthMm / normalized.stockLengthMm));
          bars.push({
            pieces: [piece],
            usedMm: piece.lengthMm,
            error: true,
            suggestion: `超原料 ${round(piece.lengthMm - normalized.stockLengthMm)} mm；建议对接 ${segments} 段 × ${round(piece.lengthMm / segments)} mm`,
          });
          return;
        }
        let best: (typeof bars)[number] | null = null;
        let remain = Infinity;
        for (const bar of bars) {
          if (bar.error) continue;
          const pad = bar.pieces.length > 0 ? normalized.kerfMm : 0;
          const rest = normalized.stockLengthMm - bar.usedMm - pad - piece.lengthMm;
          if (rest >= 0 && rest < remain) {
            best = bar;
            remain = rest;
          }
        }
        if (!best) {
          best = { pieces: [], usedMm: 0 };
          bars.push(best);
        }
        best.usedMm += (best.pieces.length > 0 ? normalized.kerfMm : 0) + piece.lengthMm;
        best.pieces.push(piece);
      });
    bars.forEach((bar, index) => {
      wood.push({
        spec,
        index: index + 1,
        pieces: bar.pieces,
        usedMm: bar.usedMm,
        stockMm: normalized.stockLengthMm,
        offcutMm: bar.error ? 0 : Math.max(0, normalized.stockLengthMm - bar.usedMm),
        utilization: bar.error ? null : bar.usedMm / normalized.stockLengthMm,
        error: Boolean(bar.error),
        suggestion: bar.suggestion ?? '',
        combo: woodComboText(bar.pieces),
      });
    });
  });

  const byThickness = new Map<number, typeof panelParts>();
  for (const part of panelParts) {
    const list = byThickness.get(part.thicknessMm) ?? [];
    list.push(part);
    byThickness.set(part.thicknessMm, list);
  }

  const panels: CutPanelSheet[] = [];
  const registers: CutRegister[] = [];
  let sheetAreaMm2 = 0;
  let sheetUsedAreaMm2 = 0;

  Array.from(byThickness.keys())
    .sort((a, b) => a - b)
    .forEach((thicknessMm) => {
      const packItems: PackItem[] = [];
      const registerMap = new Map<string, CutRegister>();
      (byThickness.get(thicknessMm) ?? []).forEach((part, copyIndex) => {
        const split = planPanelSplit(
          part.lengthMm,
          part.widthMm,
          normalized.sheetLengthMm,
          normalized.sheetWidthMm,
        );
        const regKey = `${part.name}|${round(part.lengthMm)}|${round(part.widthMm)}`;
        let register = registerMap.get(regKey);
        if (!register) {
          register = {
            regKey,
            name: part.name,
            lengthMm: part.lengthMm,
            widthMm: part.widthMm,
            thicknessMm,
            splitN: split.n,
            splitM: split.m,
            count: split.tiles.length,
            tileLengthMm: split.tileLengthMm,
            tileWidthMm: split.tileWidthMm,
            quantity: 0,
            tiles: [],
          };
          registerMap.set(regKey, register);
        }
        register.quantity += 1;
        split.tiles.forEach((tile, tileIndex) => {
          packItems.push({
            name: part.name,
            lengthMm: tile.lengthMm,
            widthMm: tile.widthMm,
            regKey,
            copy: copyIndex + 1,
            tileIndex: tileIndex + 1,
            tileCount: split.tiles.length,
          });
        });
      });

      const packed = packPanelSheets(
        packItems,
        normalized.sheetWidthMm,
        normalized.sheetLengthMm,
        normalized.sheetKerfMm,
      );
      packed.forEach((sheet, sheetIndex) => {
        const usedAreaMm2 = sheet.items.reduce((sum, item) => sum + item.widthMm * item.heightMm, 0);
        sheet.items.forEach((item) => {
          const register = registerMap.get(item.regKey);
          register?.tiles.push({
            sheetIndex: sheetIndex + 1,
            copy: item.copy,
            tileIndex: item.tileIndex,
            x: item.x,
            y: item.y,
            widthMm: item.widthMm,
            heightMm: item.heightMm,
            rotated: item.rotated,
          });
        });
        panels.push({
          thicknessMm,
          index: sheetIndex + 1,
          items: sheet.items,
          ripCuts: sheet.ripCuts,
          crossCuts: sheet.crossCuts,
          usedAreaMm2: round(usedAreaMm2, 2),
          sheetAreaMm2: normalized.sheetLengthMm * normalized.sheetWidthMm,
          utilization: usedAreaMm2 / (normalized.sheetLengthMm * normalized.sheetWidthMm),
          sheetLengthMm: normalized.sheetLengthMm,
          sheetWidthMm: normalized.sheetWidthMm,
        });
        sheetAreaMm2 += normalized.sheetLengthMm * normalized.sheetWidthMm;
        sheetUsedAreaMm2 += usedAreaMm2;
      });
      registers.push(...Array.from(registerMap.values()));
    });

  const splitAlerts = registers
    .filter((register) => register.count > 1)
    .map(
      (register) =>
        `${register.name} ${round(register.lengthMm)}×${round(register.widthMm)} × ${register.quantity} 件 → 每件拆 ${register.splitN}×${register.splitM} = ${register.count} 块（${round(register.tileLengthMm)}×${round(register.tileWidthMm)} mm）`,
    );

  return {
    settings: normalized,
    wood,
    panels,
    registers,
    splitAlerts,
    sheetCount: panels.length,
    sheetUtilization: sheetAreaMm2 > 0 ? sheetUsedAreaMm2 / sheetAreaMm2 : 0,
  };
}

const csvEscape = (value: string | number): string => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export function cuttingPlanToCsv(plan: CuttingPlan, unitName = '单元', unitType = ''): string {
  const rows: Array<Array<string | number>> = [
    ['类型', '规格 / 原板', '序号', '分件', '尺寸 mm', '位置 / 分段', '旋转 / 拆分', '利用率', '余料 mm', '备注'],
  ];
  plan.wood.forEach((bar) => {
    bar.pieces.forEach((piece, index) => {
      rows.push([
        '实木',
        bar.spec,
        `#${bar.index}`,
        piece.name,
        round(piece.lengthMm, 1),
        `第 ${index + 1} 段`,
        '',
        bar.utilization === null ? '' : `${Math.round(bar.utilization * 100)}%`,
        bar.error ? '' : round(bar.offcutMm, 1),
        bar.error ? bar.suggestion : bar.combo,
      ]);
    });
  });
  plan.panels.forEach((sheet) => {
    sheet.items.forEach((item) => {
      rows.push([
        '板材',
        `${sheet.thicknessMm}mm ${sheet.sheetLengthMm}×${sheet.sheetWidthMm}`,
        `#${sheet.index}`,
        item.name,
        `${round(item.widthMm, 1)}×${round(item.heightMm, 1)}`,
        `x=${round(item.x, 1)}, y=${round(item.y, 1)}`,
        item.rotated ? '旋转 90°' : '',
        `${Math.round(sheet.utilization * 100)}%`,
        '',
        '',
      ]);
    });
  });
  plan.registers.forEach((register) => {
    rows.push([
      '分件对应',
      `${register.thicknessMm}mm`,
      '',
      register.name,
      `${round(register.lengthMm, 1)}×${round(register.widthMm, 1)}`,
      `拆 ${register.splitN}×${register.splitM}`,
      register.count > 1 ? `共 ${register.count} 块 / 件` : '整块',
      '',
      '',
      `数量 ${register.quantity}`,
    ]);
  });
  rows.push([
    '汇总',
    `${unitName}${unitType ? ` / ${unitType}` : ''}`,
    '',
    `${plan.wood.length} 根 / ${plan.sheetCount} 张板`,
    '',
    '',
    '',
    `${Math.round(plan.sheetUtilization * 100)}%`,
    '',
    plan.splitAlerts.join('；'),
  ]);
  return `\uFEFF${rows.map((row) => row.map(csvEscape).join(',')).join('\r\n')}\r\n`;
}

const dxfPair = (code: number | string, value: string | number): string => `${code}\n${value}\n`;
const dxfNumber = (value: number): string => Number(value.toFixed(2)).toString();

export function cuttingPlanToDxf(plan: CuttingPlan): string {
  const parts: string[] = [];
  const line = (x1: number, y1: number, x2: number, y2: number, layer: string): void => {
    parts.push(
      dxfPair(0, 'LINE') +
        dxfPair(8, layer) +
        dxfPair(10, dxfNumber(x1)) +
        dxfPair(20, dxfNumber(y1)) +
        dxfPair(30, 0) +
        dxfPair(11, dxfNumber(x2)) +
        dxfPair(21, dxfNumber(y2)) +
        dxfPair(31, 0),
    );
  };
  const rect = (x: number, y: number, width: number, height: number, layer: string): void => {
    line(x, y, x + width, y, layer);
    line(x + width, y, x + width, y + height, layer);
    line(x + width, y + height, x, y + height, layer);
    line(x, y + height, x, y, layer);
  };
  const text = (x: number, y: number, height: number, value: string, layer: string): void => {
    parts.push(
      dxfPair(0, 'TEXT') +
        dxfPair(8, layer) +
        dxfPair(10, dxfNumber(x)) +
        dxfPair(20, dxfNumber(y)) +
        dxfPair(30, 0) +
        dxfPair(40, dxfNumber(height)) +
        dxfPair(1, value),
    );
  };

  let offsetX = 0;
  plan.panels.forEach((sheet) => {
    rect(offsetX, 0, sheet.sheetWidthMm, sheet.sheetLengthMm, 'SHEET');
    sheet.items.forEach((item) => {
      rect(offsetX + item.x, item.y, item.widthMm, item.heightMm, 'PIECE');
    });
    sheet.ripCuts.forEach((y) => line(offsetX, y, offsetX + sheet.sheetWidthMm, y, 'CUT'));
    sheet.crossCuts.forEach((group) => {
      group.cuts.forEach((x) => line(offsetX + x, group.y, offsetX + x, group.y + group.heightMm, 'CUT'));
    });
    text(offsetX + 40, sheet.sheetLengthMm + 60, 50, `#${sheet.index} ${sheet.thicknessMm}mm ${Math.round(sheet.utilization * 100)}%`, 'TEXT');
    offsetX += sheet.sheetWidthMm + 300;
  });

  const header =
    dxfPair(0, 'SECTION') +
    dxfPair(2, 'HEADER') +
    dxfPair(9, '$ACADVER') +
    dxfPair(1, 'AC1009') +
    dxfPair(9, '$INSUNITS') +
    dxfPair(70, 4) +
    dxfPair(0, 'ENDSEC');
  return (
    header +
    dxfPair(0, 'SECTION') +
    dxfPair(2, 'ENTITIES') +
    parts.join('') +
    dxfPair(0, 'ENDSEC') +
    dxfPair(0, 'EOF')
  );
}
