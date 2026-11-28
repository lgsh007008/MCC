'use client';

import * as React from 'react';
import type { CuttingPlan, CuttingSettings } from '@mcc/shared';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface CuttingViewProps {
  plan: CuttingPlan;
  settings: CuttingSettings;
  editable: boolean;
  onChange: (settings: CuttingSettings) => void;
}

function SettingsField({
  label,
  value,
  min = 0,
  step = 1,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  min?: number;
  step?: number;
  disabled: boolean;
  onCommit: (value: number) => void;
}): React.ReactElement {
  const [text, setText] = React.useState(String(value));
  React.useEffect(() => setText(String(value)), [value]);
  const commit = (): void => {
    const parsed = Number(text);
    if (Number.isFinite(parsed) && parsed >= min) onCommit(parsed);
    else setText(String(value));
  };
  return (
    <label className="grid gap-1.5 text-wb-meta text-foreground/70">
      {label}
      <Input
        type="number"
        value={text}
        min={min}
        step={step}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
        }}
        className="h-8 text-wb-body"
      />
    </label>
  );
}

function PanelSheetSvg({ sheet }: { sheet: CuttingPlan['panels'][number] }): React.ReactElement {
  const { sheetLengthMm: SL, sheetWidthMm: SW } = sheet;
  const fill = ['#dcebe1', '#cfe3d6', '#e6f0e8', '#f2ead9', '#e9e2f2', '#dbe8f2', '#f6e2dc'];
  return (
    <svg
      viewBox={`0 0 ${SL} ${SW}`}
      className="h-auto w-full rounded border border-border bg-[#fbfaf7]"
      role="img"
      aria-label={`原板 ${sheet.index}`}
    >
      <g transform={`translate(0 ${SW}) rotate(-90)`}>
        {sheet.items.map((item, index) => (
          <rect
            key={`${item.regKey}-${item.copy}-${item.tileIndex}`}
            x={item.x}
            y={item.y}
            width={item.widthMm}
            height={item.heightMm}
            fill={fill[index % fill.length]}
            stroke="#5c8a6d"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {sheet.ripCuts.map((y) => (
          <line
            key={`rip-${y}`}
            x1={0}
            y1={y}
            x2={SW}
            y2={y}
            stroke="#b83e38"
            strokeWidth={1.5}
            strokeDasharray="6 5"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {sheet.crossCuts.map((group) =>
          group.cuts.map((x) => (
            <line
              key={`cross-${group.y}-${x}`}
              x1={x}
              y1={group.y}
              x2={x}
              y2={group.y + group.heightMm}
              stroke="#b83e38"
              strokeWidth={1.5}
              strokeDasharray="6 5"
              vectorEffect="non-scaling-stroke"
            />
          )),
        )}
      </g>
      {sheet.items.map((item) => {
        if (Math.min(item.widthMm, item.heightMm) < 180) return null;
        const cx = item.y + item.heightMm / 2;
        const cy = SW - item.x - item.widthMm / 2;
        const size = Math.max(30, Math.min(70, Math.min(item.widthMm, item.heightMm) * 0.28));
        return (
          <text
            key={`label-${item.regKey}-${item.copy}-${item.tileIndex}`}
            x={cx}
            y={cy}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={size}
            fill="#244b34"
          >
            {item.name.length > 6 ? item.name.slice(0, 6) : item.name}
            {item.tileCount > 1 ? ` ${item.tileIndex}/${item.tileCount}` : ''}
          </text>
        );
      })}
    </svg>
  );
}

export function CuttingView({
  plan,
  settings,
  editable,
  onChange,
}: CuttingViewProps): React.ReactElement {
  const update = (patch: Partial<CuttingSettings>): void => onChange({ ...settings, ...patch });
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        <SettingsField
          label="原料长度（mm）"
          value={settings.stockLengthMm}
          min={500}
          step={100}
          disabled={!editable}
          onCommit={(value) => update({ stockLengthMm: value })}
        />
        <SettingsField
          label="锯缝（mm）"
          value={settings.kerfMm}
          min={0}
          disabled={!editable}
          onCommit={(value) => update({ kerfMm: value })}
        />
        <SettingsField
          label="原板长（mm）"
          value={settings.sheetLengthMm}
          min={300}
          step={10}
          disabled={!editable}
          onCommit={(value) => update({ sheetLengthMm: value })}
        />
        <SettingsField
          label="原板宽（mm）"
          value={settings.sheetWidthMm}
          min={300}
          step={10}
          disabled={!editable}
          onCommit={(value) => update({ sheetWidthMm: value })}
        />
        <SettingsField
          label="板料锯缝（mm）"
          value={settings.sheetKerfMm}
          min={0}
          disabled={!editable}
          onCommit={(value) => update({ sheetKerfMm: value })}
        />
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-wb-meta text-muted-foreground">
        <span>实木 / 工程木 {plan.wood.length} 根</span>
        <span>板料 {plan.sheetCount} 张</span>
        <span>板料利用率 {(plan.sheetUtilization * 100).toFixed(0)}%</span>
        <span>拼板 {plan.splitAlerts.length} 项</span>
      </div>

      {plan.splitAlerts.length > 0 ? (
        <div className="rounded border border-warning-border bg-warning-bg px-3 py-2 text-wb-meta text-warning">
          <div className="font-semibold">超原板，需拼板</div>
          {plan.splitAlerts.map((alert) => (
            <div key={alert}>{alert}</div>
          ))}
        </div>
      ) : null}

      <section className="grid gap-2">
        <h4 className="text-wb-body font-semibold">实木 / 工程木套裁</h4>
        {plan.wood.length === 0 ? (
          <p className="text-wb-meta text-muted-foreground">暂无实木 / 工程木构件</p>
        ) : (
          plan.wood.map((bar) => (
            <div key={`${bar.spec}-${bar.index}`} className="grid gap-1">
              <div className="flex items-center gap-2 text-wb-meta">
                <span className="w-16 shrink-0 font-mono text-muted-foreground">{bar.spec}</span>
                <span className="min-w-0 flex-1 truncate">
                  #{bar.index} · {bar.error ? '超原料' : `余料 ${bar.offcutMm} mm`}
                </span>
                <span className={bar.error ? 'text-destructive' : 'text-foreground'}>
                  {bar.utilization === null ? '超长' : `${(bar.utilization * 100).toFixed(0)}%`}
                </span>
              </div>
              {bar.error ? (
                <div className="rounded border border-destructive/30 bg-destructive/10 px-2 py-1 text-wb-meta text-destructive">
                  {bar.suggestion}
                </div>
              ) : (
                <div className="flex h-4 overflow-hidden rounded border border-border bg-muted">
                  {bar.pieces.map((piece, index) => (
                    <div
                      key={`${piece.name}-${index}-${piece.lengthMm}`}
                      className="flex h-full items-center justify-center border-r border-white/60 bg-[#8fbf9f] text-[9px] text-[#1d4430]"
                      style={{ flex: `0 0 ${Math.max(1, (piece.lengthMm / bar.stockMm) * 100)}%` }}
                      title={`${piece.name} ${piece.lengthMm} mm`}
                    >
                      {(piece.lengthMm / bar.stockMm) * 100 >= 12 ? piece.name : ''}
                    </div>
                  ))}
                  {bar.offcutMm > 0.5 ? (
                    <div
                      className="h-full bg-[repeating-linear-gradient(45deg,#f3efe5,#f3efe5_4px,#e7e1d2_4px,#e7e1d2_8px)]"
                      style={{ flex: `0 0 ${(bar.offcutMm / bar.stockMm) * 100}%` }}
                      title={`余料 ${bar.offcutMm} mm`}
                    />
                  ) : null}
                </div>
              )}
              <div className="truncate font-mono text-wb-meta text-muted-foreground">{bar.combo}</div>
            </div>
          ))
        )}
      </section>

      <section className="grid gap-2">
        <h4 className="text-wb-body font-semibold">板材排版</h4>
        {plan.panels.length === 0 ? (
          <p className="text-wb-meta text-muted-foreground">暂无板材构件</p>
        ) : (
          plan.panels.map((sheet) => (
            <div key={`${sheet.thicknessMm}-${sheet.index}`} className="grid gap-1 rounded border border-border p-2">
              <div className="flex items-center gap-2 text-wb-meta">
                <b className="text-foreground">#{sheet.index}</b>
                <span>
                  {sheet.thicknessMm} mm · {sheet.sheetLengthMm}×{sheet.sheetWidthMm}
                </span>
                <span className="ml-auto">{(sheet.utilization * 100).toFixed(0)}%</span>
              </div>
              <PanelSheetSvg sheet={sheet} />
              <div className="text-wb-meta text-muted-foreground">
                顺序：纵切 {sheet.ripCuts.length} 刀 → 横切{' '}
                {sheet.crossCuts.reduce((sum, group) => sum + group.cuts.length, 0)} 刀 · 余料{' '}
                {((sheet.sheetAreaMm2 - sheet.usedAreaMm2) / 1e6).toFixed(2)} m²
              </div>
            </div>
          ))
        )}
      </section>

      <section className="grid gap-2">
        <h4 className="text-wb-body font-semibold">箱板到分件对应表</h4>
        <Table density="dense" containerClassName="rounded-md border border-border">
          <TableHeader>
            <TableRow>
              <TableHead>分件</TableHead>
              <TableHead>成品尺寸</TableHead>
              <TableHead>拆分</TableHead>
              <TableHead>对应原板 / 位置</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {plan.registers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground">
                  暂无板材分件
                </TableCell>
              </TableRow>
            ) : (
              plan.registers.map((register) => (
                <TableRow key={register.regKey}>
                  <TableCell>
                    <span className="font-medium">{register.name}</span>
                    <span className="ml-1 text-wb-meta text-muted-foreground">
                      {register.thicknessMm} mm · ×{register.quantity}
                    </span>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {register.lengthMm}×{register.widthMm}
                  </TableCell>
                  <TableCell>
                    {register.count > 1 ? (
                      <span className="text-wb-meta text-destructive">
                        {register.splitN}×{register.splitM} = {register.count} 块
                      </span>
                    ) : (
                      <span className="text-wb-meta text-muted-foreground">整块</span>
                    )}
                  </TableCell>
                  <TableCell className="text-wb-meta text-muted-foreground">
                    {register.tiles.length === 0
                      ? '—'
                      : register.tiles
                          .map(
                            (tile) =>
                              `#${tile.sheetIndex} (${tile.x},${tile.y})${tile.tileIndex > 0 && register.count > 1 ? ` ${tile.tileIndex}/${register.count}` : ''}${tile.rotated ? ' ↻' : ''}`,
                          )
                          .join('；')}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
