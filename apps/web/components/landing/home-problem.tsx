'use client';

import React from 'react';
import {
  ShieldAlert,
  WifiOff,
  Bug,
  RefreshCcw,
  ChevronDownIcon,
  type LucideIcon,
} from 'lucide-react';
import { Reveal } from './reveal';
import { landingCard } from './surfaces';
import { WindowFrame } from './window-frame';

const P = 'var(--mcc-color-primary)';
const INK = '#1a1a1a';
const MID = '#737373';
const MUTED = '#e9e5dd';
const CANVAS = '#f2f2f0';
const SURFACE = '#ffffff';
const SOFT = '#d4d0c8';
const DESTRUCTIVE = '#ef4444';

const PROBLEMS: Array<{
  no: string;
  title: string;
  description: string;
  icon: LucideIcon;
}> = [
  {
    no: '01',
    title: '没有账号，没有权限，改了不留痕',
    description: '原型只有一个 admin 账号，所有人用它登录。谁改了什么查不到，销售能看财务数据，仓库能改销售单。',
    icon: ShieldAlert,
  },
  {
    no: '02',
    title: '无法在线访问，多端数据不同步',
    description: '数据只在这台电脑的浏览器里。换个浏览器、换台电脑、清个缓存，就没了。两个人同时录入，后保存的会覆盖先保存的。',
    icon: WifiOff,
  },
  {
    no: '03',
    title: '没有处理异常情况',
    description: '异常输入怎么处理？网络断了怎么办？两个人同时改同一条记录？数据类型校验有没有？AI 生成的代码只写了正常流程，这些全都漏掉了。',
    icon: Bug,
  },
  {
    no: '04',
    title: '无法持续迭代，老数据没有迁移方案',
    description: '加个字段 → 改数据库 → 老数据怎么办？改一处崩三处。原型里没有 schema 版本管理，没有迁移脚本，没有回滚机制。',
    icon: RefreshCcw,
  },
];

// === 01 账号权限：只留权限矩阵三行 + 顶部一句 ===
function PainPermissions(): React.ReactElement {
  return (
    <svg viewBox="0 0 800 340" xmlns="http://www.w3.org/2000/svg" className="h-auto w-full">
      <rect width="800" height="340" fill={CANVAS} />

      <text x="400" y="36" fill={INK} fontSize="16" fontWeight="600" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">
        所有人用 admin 登录 → 所有人能操作所有数据
      </text>

      {/* 矩阵表头 */}
      <g transform="translate(80, 60)">
        <rect x="0" y="0" width="640" height="40" rx="4" fill={MUTED} />
        <text x="80" y="26" fill={MID} fontSize="13" fontWeight="600" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">角色</text>
        {['销售单', '采购单', '库存调整', '财务', '删除数据', '系统设置'].map((h, i) => (
          <text key={h} x={160 + i * 80} y="26" fill={MID} fontSize="13" fontWeight="600" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">{h}</text>
        ))}
      </g>

      {/* 管理员全绿 */}
      <g transform="translate(80, 108)">
        <rect x="0" y="0" width="640" height="60" rx="4" fill={SURFACE} stroke={MUTED} />
        <circle cx="44" cy="30" r="18" fill={P} opacity="0.15" />
        <text x="44" y="36" fill={P} fontSize="14" fontWeight="700" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">管</text>
        <text x="78" y="35" fill={INK} fontSize="14" fontWeight="600" fontFamily="var(--mcc-font-sans), sans-serif">管理员</text>
        {[P, P, P, P, P, P].map((c, i) => (
          <g key={i}>
            <circle cx={160 + i * 80} cy="30" r="16" fill={c} opacity="0.12" />
            <text x={160 + i * 80} y="37" fill={c} fontSize="18" fontWeight="700" textAnchor="middle">✓</text>
          </g>
        ))}
      </g>

      {/* 销售全红虚线 */}
      <g transform="translate(80, 176)">
        <rect x="0" y="0" width="640" height="60" rx="4" fill={DESTRUCTIVE} opacity="0.04" stroke={DESTRUCTIVE} strokeWidth="1" strokeDasharray="3 2" />
        <circle cx="44" cy="30" r="18" fill={SOFT} />
        <text x="44" y="36" fill={MID} fontSize="14" fontWeight="600" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">销</text>
        <text x="78" y="35" fill={INK} fontSize="14" fontWeight="500" fontFamily="var(--mcc-font-sans), sans-serif">销售</text>
        {[DESTRUCTIVE, DESTRUCTIVE, DESTRUCTIVE, DESTRUCTIVE, DESTRUCTIVE, DESTRUCTIVE].map((c, i) => (
          <g key={i}>
            <circle cx={160 + i * 80} cy="30" r="16" fill={c} opacity="0.08" />
            <text x={160 + i * 80} y="37" fill={c} fontSize="18" fontWeight="700" textAnchor="middle">✗</text>
          </g>
        ))}
      </g>

      {/* 仓库全红虚线 */}
      <g transform="translate(80, 244)">
        <rect x="0" y="0" width="640" height="60" rx="4" fill={DESTRUCTIVE} opacity="0.04" stroke={DESTRUCTIVE} strokeWidth="1" strokeDasharray="3 2" />
        <circle cx="44" cy="30" r="18" fill={SOFT} />
        <text x="44" y="36" fill={MID} fontSize="14" fontWeight="600" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">仓</text>
        <text x="78" y="35" fill={INK} fontSize="14" fontWeight="500" fontFamily="var(--mcc-font-sans), sans-serif">仓库</text>
        {[DESTRUCTIVE, DESTRUCTIVE, DESTRUCTIVE, DESTRUCTIVE, DESTRUCTIVE, DESTRUCTIVE].map((c, i) => (
          <g key={i}>
            <circle cx={160 + i * 80} cy="30" r="16" fill={c} opacity="0.08" />
            <text x={160 + i * 80} y="37" fill={c} fontSize="18" fontWeight="700" textAnchor="middle">✗</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

// === 02 在线访问：张三 → 红叉 → 三个空设备 ===
function PainSync(): React.ReactElement {
  return (
    <svg viewBox="0 0 800 340" xmlns="http://www.w3.org/2000/svg" className="h-auto w-full">
      <rect width="800" height="340" fill={CANVAS} />
      <text x="400" y="36" fill={INK} fontSize="16" fontWeight="600" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">数据只在这台电脑的浏览器里</text>

      {/* 张三电脑 */}
      <g transform="translate(80, 70)">
        <rect x="0" y="0" width="220" height="160" rx="8" fill={SURFACE} stroke={MUTED} strokeWidth="1.5" />
        <text x="110" y="24" fill={MID} fontSize="12" textAnchor="middle" fontFamily="var(--mcc-font-mono), monospace">localhost:3000/demo</text>
        <line x1="10" y1="34" x2="210" y2="34" stroke={MUTED} strokeWidth="1" />
        {['orders', 'inventory', 'customers'].map((name, i) => (
          <g key={name}>
            <rect x="12" y={44 + i * 30} width="96" height="24" rx="4" fill={P} opacity="0.12" />
            <text x="20" y={61 + i * 30} fill={P} fontSize="13" fontWeight="600" fontFamily="var(--mcc-font-mono), monospace">{name}</text>
            <text x="174" y={61 + i * 30} fill={P} fontSize="13" fontWeight="600" textAnchor="end" fontFamily="var(--mcc-font-sans), sans-serif">✓ 有数据</text>
          </g>
        ))}
      </g>

      {/* 红叉 */}
      <g>
        <circle cx="340" cy="150" r="28" fill={DESTRUCTIVE} opacity="0.1" />
        <text x="340" y="161" fill={DESTRUCTIVE} fontSize="28" fontWeight="700" textAnchor="middle">✕</text>
        <text x="340" y="202" fill={DESTRUCTIVE} fontSize="12" fontWeight="600" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">没有服务器</text>
      </g>

      {/* 三个空设备 + 红叉辐射虚线 */}
      {[
        { x: 400, y: 70, lineTo: { x: 400, y: 105 }, icon: '💻', label: '另一台电脑', who: '李四' },
        { x: 600, y: 140, lineTo: { x: 580, y: 175 }, icon: '📱', label: '手机浏览器', who: '王五' },
        { x: 600, y: 220, lineTo: { x: 580, y: 220 }, icon: '🧹', label: '清了缓存', who: '全没了' },
      ].map((d, i) => (
        <g key={i}>
          {/* 从红叉中心辐射到卡片外侧边缘，不穿过卡片 */}
          <line x1="340" y1="150" x2={d.lineTo.x} y2={d.lineTo.y} stroke={DESTRUCTIVE} strokeWidth="1.5" strokeDasharray="4 3" opacity="0.6" />
          {/* 设备卡片 */}
          <rect x={d.x} y={d.y} width="180" height="70" rx="8" fill={SURFACE} stroke={SOFT} strokeWidth="1.5" strokeDasharray="3 2" />
          <text x={d.x + 14} y={d.y + 44} fontSize="22">{d.icon}</text>
          <text x={d.x + 48} y={d.y + 30} fill={INK} fontSize="13" fontWeight="600" fontFamily="var(--mcc-font-sans), sans-serif">{d.label}</text>
          <text x={d.x + 48} y={d.y + 48} fill={DESTRUCTIVE} fontSize="13" fontWeight="600" fontFamily="var(--mcc-font-sans), sans-serif">❌ 空的 · {d.who}</text>
        </g>
      ))}
    </svg>
  );
}

// === 03 边界条件：2×2 四个大字 ===
function PainEdgeCases(): React.ReactElement {
  const cases = [
    { icon: '⚠️', title: '空值没校验' },
    { icon: '💥', title: '并发没加锁' },
    { icon: '📡', title: '网络断了没处理' },
    { icon: '🗑️', title: '删除没二次确认' },
  ];
  return (
    <svg viewBox="0 0 800 340" xmlns="http://www.w3.org/2000/svg" className="h-auto w-full">
      <rect width="800" height="340" fill={CANVAS} />
      <text x="400" y="36" fill={INK} fontSize="16" fontWeight="600" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">AI 只写了正常流程，异常情况全漏掉了</text>

      {cases.map((c, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = 80 + col * 360;
        const y = 60 + row * 130;
        return (
          <g key={c.title}>
            <rect x={x} y={y} width="340" height="110" rx="8" fill={SURFACE} stroke={DESTRUCTIVE} strokeWidth="1" strokeDasharray="4 3" opacity="0.95" />
            <text x={x + 24} y={y + 60} fontSize="44">{c.icon}</text>
            <text x={x + 76} y={y + 56} fill={INK} fontSize="18" fontWeight="700" fontFamily="var(--mcc-font-sans), sans-serif">{c.title}</text>
          </g>
        );
      })}

      {/* 底部总结 */}
      <g transform="translate(80, 308)">
        <rect x="0" y="0" width="640" height="32" rx="8" fill={DESTRUCTIVE} opacity="0.06" stroke={DESTRUCTIVE} strokeWidth="1" strokeDasharray="4 3" />
        <text x="320" y="21" fill={DESTRUCTIVE} fontSize="13" fontWeight="700" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">
          演示时全都没问题 · 真实用起来每天都有新的崩法
        </text>
      </g>
    </svg>
  );
}

// === 04 持续迭代：Git 分支 + 老表→新表+崩了 ===
function PainMigration(): React.ReactElement {
  return (
    <svg viewBox="0 0 800 340" xmlns="http://www.w3.org/2000/svg" className="h-auto w-full">
      <rect width="800" height="340" fill={CANVAS} />
      <text x="400" y="36" fill={INK} fontSize="16" fontWeight="600" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">想加一个字段 → 牵出一串问题</text>

      {/* 老表 → 红叉 → 新表 → 崩了 */}
      <g transform="translate(80, 56)">
        {/* 老表 */}
        <g>
          <rect x="0" y="0" width="180" height="230" rx="8" fill={SURFACE} stroke={MUTED} strokeWidth="1.5" />
          <rect x="0" y="0" width="180" height="36" rx="8" fill={MUTED} />
          <text x="90" y="25" fill={INK} fontSize="13" fontWeight="700" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">orders（旧表）</text>
          <text x="90" y="110" fill={INK} fontSize="40" fontWeight="700" textAnchor="middle" fontFamily="var(--mcc-font-mono), monospace">1,284</text>
          <text x="90" y="138" fill={MID} fontSize="13" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">条老数据</text>
          <line x1="20" y1="164" x2="160" y2="164" stroke={MUTED} strokeWidth="1" />
          <text x="90" y="188" fill={INK} fontSize="12" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">无 status 字段</text>
          <text x="90" y="208" fill={INK} fontSize="12" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">无 forecast 字段</text>
        </g>

        {/* 中间红叉 */}
        <circle cx="220" cy="115" r="22" fill={DESTRUCTIVE} opacity="0.1" />
        <text x="220" y="124" fill={DESTRUCTIVE} fontSize="22" fontWeight="700" textAnchor="middle">✕</text>

        {/* 新表 */}
        <g>
          <rect x="260" y="0" width="200" height="230" rx="8" fill={SURFACE} stroke={DESTRUCTIVE} strokeWidth="1" strokeDasharray="4 3" />
          <rect x="260" y="0" width="200" height="36" rx="8" fill={DESTRUCTIVE} opacity="0.06" />
          <text x="360" y="25" fill={DESTRUCTIVE} fontSize="13" fontWeight="700" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">orders（新表）</text>
          <line x1="280" y1="56" x2="440" y2="56" stroke={MUTED} strokeWidth="1" />
          <text x="280" y="82" fill={MID} fontSize="12" fontFamily="var(--mcc-font-mono), monospace">id INT PK</text>
          <text x="280" y="102" fill={MID} fontSize="12" fontFamily="var(--mcc-font-mono), monospace">customer VARCHAR</text>
          <text x="280" y="122" fill={P} fontSize="12" fontWeight="700" fontFamily="var(--mcc-font-mono), monospace">+ status ENUM ← 新增</text>
          <text x="280" y="142" fill={P} fontSize="12" fontWeight="700" fontFamily="var(--mcc-font-mono), monospace">+ forecast DECIMAL ← 新增</text>
          <line x1="280" y1="160" x2="440" y2="160" stroke={MUTED} strokeWidth="1" />
          <text x="360" y="188" fill={DESTRUCTIVE} fontSize="12" fontWeight="600" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">老数据这两个字段</text>
          <text x="360" y="208" fill={DESTRUCTIVE} fontSize="13" fontWeight="700" textAnchor="middle" fontFamily="var(--mcc-font-mono), monospace">= NULL</text>
        </g>

        {/* 崩了 */}
        <g>
          <rect x="500" y="0" width="220" height="230" rx="8" fill={DESTRUCTIVE} opacity="0.08" stroke={DESTRUCTIVE} strokeWidth="1" strokeDasharray="4 3" />
          <text x="610" y="82" fontSize="48" textAnchor="middle">💥</text>
          <text x="610" y="114" fill={DESTRUCTIVE} fontSize="15" fontWeight="700" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">应用层崩了</text>
          <line x1="520" y1="134" x2="700" y2="134" stroke={DESTRUCTIVE} strokeWidth="1" opacity="0.3" />
          <text x="610" y="160" fill={MID} fontSize="12" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">因为 NULL 值，</text>
          <text x="610" y="180" fill={MID} fontSize="12" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">所有引用 status 的</text>
          <text x="610" y="200" fill={MID} fontSize="12" textAnchor="middle" fontFamily="var(--mcc-font-sans), sans-serif">地方全炸了</text>
        </g>
      </g>
    </svg>
  );
}

const PAIN_VISUALS = [PainPermissions, PainSync, PainEdgeCases, PainMigration];

// 痛点屏
export function HomeProblem(): React.ReactElement {
  const [active, setActive] = React.useState(0);
  const current = PROBLEMS[active] ?? PROBLEMS[0]!;
  const CurrentVisual = PAIN_VISUALS[active] ?? PAIN_VISUALS[0]!;

  return (
    <section id="why" className="scroll-mt-24 border-t border-landing-line bg-landing-section">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
            原型是 demo，不是系统
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
            AI 已经让业务方可以亲手参与系统构建。
            原型解决了"做什么"，但没解决"怎么上线"。
          </p>
        </Reveal>

        <div className="mt-8 lg:hidden" data-testid="home-problem-mobile">
          <div className="flex flex-col gap-2">
            {PROBLEMS.map((item, index) => {
              const Icon = item.icon;
              const Visual = PAIN_VISUALS[index]!;
              const selected = active === index;
              return (
                <div
                  key={item.no}
                  className={`overflow-hidden rounded-md border transition-colors ${
                    selected
                      ? 'border-primary/20 bg-primary/5'
                      : 'border-landing-line bg-landing-surface'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={selected}
                    aria-controls={`pain-panel-${item.no}`}
                    onClick={() => setActive(index)}
                    className="flex w-full items-center gap-2.5 px-2.5 py-3 text-left"
                  >
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-md ${
                        selected
                          ? 'bg-primary/10 text-destructive'
                          : 'bg-landing-surface text-foreground/65'
                      }`}
                    >
                      <Icon className="size-[18px]" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-1.5">
                        <span className="font-mono text-[13px] font-bold tabular-nums text-foreground/50">
                          {item.no}
                        </span>
                        <span
                          className={`text-[14px] font-semibold leading-6 ${
                            selected ? 'text-foreground' : 'text-foreground/80'
                          }`}
                        >
                          {item.title}
                        </span>
                      </span>
                    </span>
                    <ChevronDownIcon
                      className={`size-4 shrink-0 text-muted-foreground transition-transform ${
                        selected ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {selected ? (
                    <div
                      id={`pain-panel-${item.no}`}
                      className="border-t border-landing-line/60 px-3 pb-4 pt-3"
                    >
                      <p className="text-sm leading-6 text-muted-foreground">{item.description}</p>
                      <div className={`${landingCard} mt-4 overflow-hidden`}>
                        <div className="overflow-x-auto">
                          <div className="min-w-[640px]">
                            <div
                              key={item.no}
                              className="landing-swap relative overflow-hidden bg-landing-canvas"
                            >
                              <WindowFrame title={`痛点 ${item.no} · ${item.title}`}>
                                <Visual />
                              </WindowFrame>
                            </div>
                          </div>
                        </div>
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">左右滑动查看完整示意</p>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-8 hidden gap-6 lg:grid lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-start lg:gap-10">
          <div className="flex min-w-0 flex-col gap-4">
            <div
              role="tablist"
              aria-label="痛点列表"
              className="flex min-h-[400px] w-full flex-col gap-2"
            >
              {PROBLEMS.map((item, index) => {
                const Icon = item.icon;
                const selected = active === index;
                return (
                  <button
                    key={item.no}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => setActive(index)}
                    className={`flex w-full shrink-0 items-center gap-3 rounded-md border px-3 py-3 text-left transition-colors ${
                      selected
                        ? 'border-primary/20 bg-primary/5'
                        : 'border-transparent hover:bg-landing-surface'
                    }`}
                  >
                    <span
                      className={`grid size-9 shrink-0 place-items-center rounded-md ${
                        selected ? 'bg-primary/10 text-destructive' : 'bg-landing-surface text-foreground/65'
                      }`}
                    >
                      <Icon className="size-[18px]" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-baseline gap-2">
                        <span className="font-mono text-sm font-bold tabular-nums text-foreground/50">
                          {item.no}
                        </span>
                        <span
                          className={`text-base font-semibold ${
                            selected ? 'text-foreground' : 'text-foreground/80'
                          }`}
                        >
                          {item.title}
                        </span>
                      </span>
                      {selected ? (
                        <span className="mt-1 block text-sm leading-5 text-muted-foreground">
                          {item.description}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`${landingCard} overflow-hidden`}>
            <div
              key={current.no}
              className="landing-swap relative overflow-hidden bg-landing-canvas"
            >
              <WindowFrame title={`痛点 ${current.no} · ${current.title}`}>
                <CurrentVisual />
              </WindowFrame>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
