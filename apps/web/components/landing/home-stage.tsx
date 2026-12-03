import { ScrollText, ShieldCheck, Users, type LucideIcon } from 'lucide-react';
import { WindowFrame } from './window-frame';

const FLOAT_CARDS: Array<{ icon: LucideIcon; title: string; note: string }> = [
  { icon: Users, title: '多人在线', note: '账号与角色权限' },
  { icon: ScrollText, title: '操作留痕', note: '每一步都有记录' },
  { icon: ShieldCheck, title: '自动备份', note: '数据不再丢失' },
];

// 进销存软件数据看板 SVG：销售 / 采购 / 库存 / 财务 四大模块真实字段
function ProductMockup(): React.ReactElement {
  const P = 'var(--mcc-color-primary)';
  const PL = 'var(--mcc-color-primary-hover)';
  const muted = '#e9e5dd';
  const canvas = '#f2f2f0';
  const surface = '#ffffff';
  const ink = '#1a1a1a';
  const mid = '#737373';
  const soft = '#d4d0c8';

  return (
    <svg
      viewBox="0 0 1440 900"
      xmlns="http://www.w3.org/2000/svg"
      className="h-auto w-full"
      aria-label="进销存数据看板"
      role="img"
    >
      <rect width="1440" height="900" fill={canvas} />

      {/* === 顶部导航 === */}
      <rect width="1440" height="56" fill={surface} />
      <line x1="0" y1="56" x2="1440" y2="56" stroke={muted} strokeWidth="1.5" />
      <rect x="28" y="16" width="22" height="22" rx="4" fill={P} />
      <text x="58" y="32" fill={ink} fontSize="14" fontWeight="600" fontFamily="var(--mcc-font-sans), sans-serif">
        进销存 · 经营看板
      </text>
      <rect x="260" y="14" width="320" height="28" rx="6" fill={muted} opacity="0.4" />
      <text x="276" y="33" fill={mid} fontSize="12" fontFamily="var(--mcc-font-sans), sans-serif" opacity="0.6">
        搜索单号 / 商品 / 客户
      </text>
      <rect x="1220" y="16" width="72" height="24" rx="6" fill={P} />
      <text x="1234" y="32" fill="#fff" fontSize="11" fontWeight="500" fontFamily="var(--mcc-font-sans), sans-serif">
        新建单据
      </text>
      <circle cx="1328" cy="28" r="12" fill={muted} opacity="0.6" />
      <circle cx="1360" cy="28" r="12" fill={muted} opacity="0.6" />

      {/* === 侧边栏 === */}
      <rect x="0" y="56" width="200" height="844" fill={surface} />
      <line x1="200" y1="56" x2="200" y2="900" stroke={muted} strokeWidth="1.5" />

      {/* 侧栏：仪表盘高亮 + 进销存核心模块 */}
      {[
        { y: 90, label: '仪表盘', active: true },
        { y: 126, label: '销售管理', active: false },
        { y: 162, label: '采购管理', active: false },
        { y: 198, label: '库存中心', active: false },
        { y: 234, label: '财务中心', active: false },
        { y: 270, label: '基础资料', active: false },
        { y: 306, label: '审计日志', active: false },
        { y: 342, label: '系统设置', active: false },
      ].map((m) => (
        <g key={m.label}>
          {m.active ? (
            <rect x="8" y={m.y - 6} width="184" height="28" rx="6" fill={P} opacity="0.1" />
          ) : null}
          {m.active ? <rect x="8" y={m.y - 6} width="4" height="28" rx="2" fill={P} /> : null}
          <circle cx="24" cy={m.y + 8} r="4" fill={m.active ? P : soft} />
          <text x="40" y={m.y + 12} fill={m.active ? P : mid} fontSize="13"
            fontWeight={m.active ? 600 : 400} fontFamily="var(--mcc-font-sans), sans-serif"
            opacity={m.active ? 1 : 0.7}>{m.label}</text>
        </g>
      ))}

      {/* 侧栏底部用户 */}
      <circle cx="100" cy="856" r="16" fill={P} opacity="0.2" />
      <text x="124" y="852" fill={ink} fontSize="12" fontWeight="500" fontFamily="var(--mcc-font-sans), sans-serif">
        运营主管
      </text>
      <text x="124" y="868" fill={mid} fontSize="10" fontFamily="var(--mcc-font-sans), sans-serif" opacity="0.6">
        管理组
      </text>

      {/* === 主内容区标题 === */}
      <text x="228" y="92" fill={ink} fontSize="18" fontWeight="600" fontFamily="var(--mcc-font-sans), sans-serif">
        进销存经营看板
      </text>
      <text x="228" y="112" fill={mid} fontSize="12" fontFamily="var(--mcc-font-sans), sans-serif" opacity="0.6">
        销售 · 采购 · 库存 · 财务 四大模块今日实时数据
      </text>

      {/* 时间筛选 */}
      <rect x="1200" y="70" width="56" height="28" rx="6" fill={surface} stroke={muted} strokeWidth="1.5" />
      <text x="1216" y="88" fill={mid} fontSize="11" fontFamily="var(--mcc-font-sans), sans-serif">今天</text>
      <rect x="1262" y="70" width="56" height="28" rx="6" fill={P} opacity="0.15" />
      <text x="1278" y="88" fill={P} fontSize="11" fontWeight="500" fontFamily="var(--mcc-font-sans), sans-serif">本月</text>

      {/* === 4 个 KPI（进销存四大模块核心指标）=== */}
      {[
        { x: 228, v: '¥ 186.4万', l: '本月销售额', t: '+23.6%', up: true },
        { x: 458, v: '¥ 142.8万', l: '本月采购额', t: '+15.2%', up: true },
        { x: 688, v: '¥ 528.6万', l: '库存账面价值', t: '-4.8%', up: false },
        { x: 918, v: '¥ 28.5万', l: '本月毛利', t: '毛利率 15.3%', up: true },
      ].map((kpi) => (
        <g key={kpi.l}>
          <rect x={kpi.x} y="120" width="210" height="100" rx="12" fill={surface} stroke={muted} strokeWidth="1.5" />
          <text x={kpi.x + 20} y="154" fill={mid} fontSize="11" fontFamily="var(--mcc-font-sans), sans-serif" opacity="0.6">
            {kpi.l}
          </text>
          <text x={kpi.x + 20} y="186" fill={ink} fontSize="24" fontWeight="700" fontFamily="var(--mcc-font-sans), sans-serif">
            {kpi.v}
          </text>
          <text x={kpi.x + 20} y="208" fill={kpi.up ? P : '#ef4444'} fontSize="11" fontWeight="500"
            fontFamily="var(--mcc-font-sans), sans-serif">
            {kpi.up ? '▲' : '▼'} {kpi.t}
          </text>
        </g>
      ))}

      {/* === 折线图：近 12 月销售/采购对比 === */}
      <rect x="228" y="240" width="560" height="260" rx="12" fill={surface} stroke={muted} strokeWidth="1.5" />
      <text x="248" y="272" fill={ink} fontSize="14" fontWeight="600" fontFamily="var(--mcc-font-sans), sans-serif">
        近 12 月 · 销售 / 采购 金额对比
      </text>
      <circle cx="520" cy="268" r="4" fill={P} />
      <text x="530" y="272" fill={mid} fontSize="11" fontFamily="var(--mcc-font-sans), sans-serif" opacity="0.7">销售额</text>
      <circle cx="610" cy="268" r="4" fill={PL} />
      <text x="620" y="272" fill={mid} fontSize="11" fontFamily="var(--mcc-font-sans), sans-serif" opacity="0.7">采购额</text>

      {/* Y 轴网格 */}
      {[
        { y: 290, v: '200万' }, { y: 330, v: '160万' }, { y: 370, v: '120万' },
        { y: 410, v: '80万' }, { y: 450, v: '40万' },
      ].map((g) => (
        <g key={g.y}>
          <line x1="290" y1={g.y} x2="760" y2={g.y} stroke={muted} strokeWidth="1" opacity="0.4" strokeDasharray="4 4" />
          <text x="272" y={g.y + 3} fill={mid} fontSize="9" fontFamily="var(--mcc-font-mono), monospace"
            opacity="0.5" textAnchor="end">{g.v}</text>
        </g>
      ))}

      {/* X 轴月份（6-11 月）*/}
      {['6月', '7月', '8月', '9月', '10月', '11月'].map((m, i) => (
        <text key={m} x={310 + i * 75} y="468" fill={mid} fontSize="11" fontFamily="var(--mcc-font-sans), sans-serif"
          opacity="0.6">{m}</text>
      ))}

      {/* 销售曲线（主色，实线） */}
      {/* 坐标：x 从 310 开始，每 75 间隔；y：290=200万，450=40万 → scale = (200-y)*160/160 = 200-y */}
      {/* 销售数据：6月85, 7月98, 8月112, 9月128, 10月156, 11月186 */}
      {(() => {
        const sales = [85, 98, 112, 128, 156, 186];
        const purchase = [72, 82, 95, 108, 132, 142];
        const xs = [310, 385, 460, 535, 610, 685];
        const toY = (v: number) => 450 - (v / 200) * 160;
        const mkPath = (arr: number[]) => arr.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xs[i]} ${toY(v)}`).join(' ');
        return (
          <g>
            <path d={mkPath(sales)} fill="none" stroke={P} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d={`${mkPath(sales)} L 685 450 L 310 450 Z`} fill={P} opacity="0.08" />
            <path d={mkPath(purchase)} fill="none" stroke={PL} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
            {sales.map((v, i) => (
              <g key={`s${i}`}>
                <circle cx={xs[i]} cy={toY(v)} r="5" fill={surface} stroke={P} strokeWidth="2" />
                <text x={xs[i]} y={toY(v) - 12} fill={ink} fontSize="9" fontWeight="600" textAnchor="middle"
                  fontFamily="var(--mcc-font-mono), monospace">¥{v}万</text>
              </g>
            ))}
          </g>
        );
      })()}

      {/* === 柱状图：库存周转率 vs 滞销品 === */}
      <rect x="818" y="240" width="394" height="260" rx="12" fill={surface} stroke={muted} strokeWidth="1.5" />
      <text x="838" y="272" fill={ink} fontSize="14" fontWeight="600" fontFamily="var(--mcc-font-sans), sans-serif">
        库存周转 · 本月 TOP 6 品类
      </text>

      {/* 柱子（品类 + 真实周转天数） */}
      {[
        { h: 140, pct: '5.2', c: P, label: '电器配件' },
        { h: 110, pct: '4.1', c: PL, label: '五金工具' },
        { h: 160, pct: '6.8', c: P, label: '包装材料' },
        { h: 60, pct: '1.2', c: '#ef4444', label: '运动器材' },
        { h: 100, pct: '3.8', c: PL, label: '办公用品' },
        { h: 130, pct: '4.9', c: P, label: '电子元件' },
      ].map((bar, i) => {
        const x = 858 + i * 56;
        const y = 470 - bar.h;
        return (
          <g key={i}>
            <rect x={x} y={y} width="32" height={bar.h} rx="4" fill={bar.c} opacity="0.85" />
            <text x={x + 16} y={y - 6} fill={ink} fontSize="9" fontWeight="600" textAnchor="middle"
              fontFamily="var(--mcc-font-mono), monospace">{bar.pct}次</text>
            <text x={x + 16} y="488" fill={mid} fontSize="10" textAnchor="middle"
              fontFamily="var(--mcc-font-sans), sans-serif" opacity="0.7">{bar.label}</text>
          </g>
        );
      })}
      <text x="1190" y="466" fill={mid} fontSize="9" textAnchor="end" opacity="0.5"
        fontFamily="var(--mcc-font-sans), sans-serif">周转次数 / 月</text>

      {/* === 环形图：应收应付 === */}
      <rect x="228" y="520" width="380" height="240" rx="12" fill={surface} stroke={muted} strokeWidth="1.5" />
      <text x="248" y="552" fill={ink} fontSize="14" fontWeight="600" fontFamily="var(--mcc-font-sans), sans-serif">
        应收 / 应付 · 本月占比
      </text>

      {/* 环形 */}
      <circle cx="340" cy="640" r="60" fill="none" stroke={muted} strokeWidth="14" opacity="0.4" />
      {/* 应收 58% */}
      <circle cx="340" cy="640" r="60" fill="none" stroke={P} strokeWidth="14"
        strokeDasharray="218.6 376.99" strokeDashoffset="0" strokeLinecap="round"
        transform="rotate(-90 340 640)" />
      {/* 应付 32% */}
      <circle cx="340" cy="640" r="60" fill="none" stroke={PL} strokeWidth="14"
        strokeDasharray="120.6 376.99" strokeDashoffset="-218.6" strokeLinecap="round"
        transform="rotate(-90 340 640)" />
      {/* 预收 10% */}
      <circle cx="340" cy="640" r="60" fill="none" stroke="#7dd3c0" strokeWidth="14"
        strokeDasharray="37.8 376.99" strokeDashoffset="-339.2" strokeLinecap="round"
        transform="rotate(-90 340 640)" />

      {/* 中心数字 */}
      <text x="340" y="636" fill={ink} fontSize="20" fontWeight="700" textAnchor="middle"
        fontFamily="var(--mcc-font-mono), monospace">¥ 142.8万</text>
      <text x="340" y="654" fill={mid} fontSize="10" textAnchor="middle"
        fontFamily="var(--mcc-font-sans), sans-serif" opacity="0.6">本月总额</text>

      {/* 图例 */}
      {[
        { l: '应收账款', v: '82.8万', c: P },
        { l: '应付账款', v: '45.8万', c: PL },
        { l: '预收账款', v: '14.2万', c: '#7dd3c0' },
      ].map((d, i) => (
        <g key={d.l}>
          <circle cx="450" cy={590 + i * 24} r="6" fill={d.c} />
          <text x="462" y={594 + i * 24} fill={ink} fontSize="11" fontWeight="500"
            fontFamily="var(--mcc-font-sans), sans-serif">{d.l}</text>
          <text x="462" y={606 + i * 24} fill={mid} fontSize="10"
            fontFamily="var(--mcc-font-mono), monospace" opacity="0.7">{d.v}</text>
        </g>
      ))}

      {/* === 审批流 · 待办事项 === */}
      <rect x="628" y="520" width="494" height="240" rx="12" fill={surface} stroke={muted} strokeWidth="1.5" />
      <text x="648" y="552" fill={ink} fontSize="14" fontWeight="600" fontFamily="var(--mcc-font-sans), sans-serif">
        审批留痕 · 今日待办
      </text>

      {[
        { t: '销售单审批', who: '单号 SO-20261203-008', v: '¥ 12,480', status: '待审', c: '#f59e0b' },
        { t: '采购单审批', who: '单号 PO-20261203-012', v: '¥ 38,600', status: '待审', c: '#f59e0b' },
        { t: '退货单审批', who: '单号 RT-20261203-003', v: '¥ 5,200', status: '紧急', c: '#ef4444' },
        { t: '库存盘点调整', who: '仓库 A 区 · 电子元件', v: '差异 +12 件', status: '已通过', c: P },
        { t: '应收核销', who: '客户 CT-202611-045', v: '¥ 26,800', status: '待审', c: '#f59e0b' },
      ].map((a, i) => {
        const y = 580 + i * 32;
        return (
          <g key={i}>
            <circle cx="662" cy={y + 8} r="5" fill={a.c} opacity="0.85" />
            <text x="680" y={y + 4} fill={ink} fontSize="12" fontWeight="500"
              fontFamily="var(--mcc-font-sans), sans-serif">{a.t}</text>
            <text x="680" y={y + 18} fill={mid} fontSize="10"
              fontFamily="var(--mcc-font-mono), monospace" opacity="0.6">{a.who}</text>
            <text x="1010" y={y + 8} fill={ink} fontSize="11" fontWeight="600"
              fontFamily="var(--mcc-font-mono), monospace" textAnchor="end">{a.v}</text>
            <rect x="1050" y={y + 2} width="56" height="16" rx="8" fill={a.c} opacity="0.85" />
            <text x="1078" y={y + 14} fill="#fff" fontSize="10" fontWeight="500" textAnchor="middle"
              fontFamily="var(--mcc-font-sans), sans-serif">{a.status}</text>
            {i < 4 ? <line x1="656" y1={y + 26} x2="1110" y2={y + 26} stroke={muted} strokeWidth="1" opacity="0.3" /> : null}
          </g>
        );
      })}

      {/* === 热销商品 TOP 5 === */}
      <rect x="1142" y="520" width="270" height="240" rx="12" fill={surface} stroke={muted} strokeWidth="1.5" />
      <text x="1162" y="552" fill={ink} fontSize="14" fontWeight="600" fontFamily="var(--mcc-font-sans), sans-serif">
        本月热销商品 TOP 5
      </text>

      {[
        { n: '01', name: '电动螺丝刀 Pro', qty: '1,286 件', rev: '¥ 38.6万' },
        { n: '02', name: '不锈钢螺丝 M4×20', qty: '8,520 包', rev: '¥ 12.8万' },
        { n: '03', name: 'LED 灯管 1.2m', qty: '6,240 根', rev: '¥ 9.6万' },
        { n: '04', name: '纸箱 40×30×20', qty: '4,800 只', rev: '¥ 7.2万' },
        { n: '05', name: '接线端子 UK-10N', qty: '3,560 盒', rev: '¥ 6.4万' },
      ].map((row, i) => {
        const y = 580 + i * 32;
        return (
          <g key={row.n}>
            {i < 4 ? <line x1="1158" y1={y + 26} x2="1412" y2={y + 26} stroke={muted} strokeWidth="1" opacity="0.3" /> : null}
            <rect x="1158" y={y + 6} width="24" height="20" rx="4" fill={P} opacity={i === 0 ? 1 : 0.3} />
            <text x="1170" y={y + 20} fill={surface} fontSize="10" fontWeight="700" textAnchor="middle"
              fontFamily="var(--mcc-font-mono), monospace">{row.n}</text>
            <text x="1190" y={y + 14} fill={ink} fontSize="11" fontWeight="500"
              fontFamily="var(--mcc-font-sans), sans-serif">{row.name}</text>
            <text x="1190" y={y + 26} fill={mid} fontSize="10" opacity="0.6"
              fontFamily="var(--mcc-font-sans), sans-serif">{row.qty}</text>
            <text x="1400" y={y + 20} fill={ink} fontSize="11" fontWeight="600" textAnchor="end"
              fontFamily="var(--mcc-font-mono), monospace">{row.rev}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function HomeStage(): React.ReactElement {
  return (
    <div data-testid="home-stage" className="relative">
      <div className="transition-transform duration-700 ease-out [transform:perspective(2000px)_rotateY(-2deg)] hover:[transform:perspective(2000px)_rotateY(0deg)]">
        <WindowFrame title="进销存 · 经营看板">
          <ProductMockup />
        </WindowFrame>
      </div>

      <div className="hidden lg:block">
        {FLOAT_CARDS.map((card, index) => {
          const Icon = card.icon;
          const position =
            index === 0
              ? '-left-5 top-10'
              : index === 1
                ? '-right-4 top-1/2 -translate-y-1/2'
                : '-bottom-5 left-10';
          return (
            <div
              key={card.title}
              className={`absolute ${position} flex items-center gap-2.5 rounded-card-lg border border-landing-line/40 bg-landing-surface/80 px-3.5 py-2.5 shadow-float backdrop-blur-sm`}
            >
              <span className="grid size-8 place-items-center rounded-md bg-primary/10 text-link">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-semibold text-foreground">{card.title}</p>
                <p className="text-landing-meta text-muted-foreground">{card.note}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
