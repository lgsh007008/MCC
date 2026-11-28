'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { Play, Rotate3d } from 'lucide-react';
import { PALLET_TEMPLATE_OPTIONS } from '@mcc/shared';
import { DrawingView2D } from '@/components/packaging/drawing-view-2d';
import { cn } from '@/lib/utils';
import { formatDemoNumber, type DemoModel, type DemoTemplate } from '@/lib/landing/demo';

const Stage3D = dynamic(() => import('./stage-3d'), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center text-xs text-muted-foreground">
      正在加载 3D…
    </div>
  ),
});

type ViewMode = '2d' | '3d';

export interface PublicStageProps {
  demo: DemoModel;
  /** 当前产品名，用于 2D 图的无障碍描述 */
  productName?: string;
  template?: DemoTemplate;
  onTemplateChange?: (value: DemoTemplate) => void;
  /** 顶栏下方的结构胶囊，首屏使用 */
  showTemplates?: boolean;
  /** 2D / 3D 页签，工作台使用 */
  showViewToggle?: boolean;
  showStats?: boolean;
  /** 顶部标签 / 视图切换栏；首屏关闭，只留画布本体 */
  showHeader?: boolean;
  /** 桌面进入视口后缓慢自动旋转；手机始终先出 2D 海报 */
  autoRotate?: boolean;
  label?: string;
  /** 舞台表面强度：首屏用 stage（更强投影），其余用 card */
  emphasis?: 'card' | 'stage';
  /** 无卡片外观：透明底、无边框与投影，用于认证页整块画布 */
  bare?: boolean;
  className?: string;
  /** 画布区域宽高比，默认 16:10 */
  stageClassName?: string;
  testId?: string;
}

// 公共托盘舞台（design/落地页.md §4 / §5）：
// 白卡 + 深色 3D 画布；2D 海报使用浅灰底，深色只作为 3D 视图的重点点缀。
// 桌面进入视口后懒加载 3D，手机点击「看 3D」再加载；离开视口或减少动态效果时停止旋转。
export function PublicStage({
  demo,
  productName = '托盘',
  template,
  onTemplateChange,
  showTemplates = false,
  showViewToggle = false,
  showStats = true,
  showHeader = true,
  autoRotate = true,
  label = '实时演示',
  emphasis = 'card',
  bare = false,
  className,
  stageClassName = 'aspect-[16/10]',
  testId,
}: PublicStageProps): React.ReactElement {
  const [view, setView] = React.useState<ViewMode>('3d');
  const [load3d, setLoad3d] = React.useState(false);
  const [manual3d, setManual3d] = React.useState(false);
  const [fallback, setFallback] = React.useState(false);
  const [inView, setInView] = React.useState(false);
  const [isDesktop, setIsDesktop] = React.useState(false);
  const [reducedMotion, setReducedMotion] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const desktop = window.matchMedia('(min-width: 768px)');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = (): void => {
      setIsDesktop(desktop.matches);
      setReducedMotion(motion.matches);
    };
    sync();
    desktop.addEventListener('change', sync);
    motion.addEventListener('change', sync);
    return () => {
      desktop.removeEventListener('change', sync);
      motion.removeEventListener('change', sync);
    };
  }, []);

  React.useEffect(() => {
    const element = rootRef.current;
    if (!element) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => setInView(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    if (isDesktop && inView && view === '3d' && !fallback) {
      setLoad3d(true);
    }
  }, [isDesktop, inView, view, fallback]);

  const show3d =
    view === '3d' && load3d && (isDesktop || manual3d) && !fallback;
  const spinning = autoRotate && inView && !reducedMotion && show3d;

  const open3d = (): void => {
    setView('3d');
    setManual3d(true);
    setLoad3d(true);
  };

  return (
    <div
      ref={rootRef}
      data-testid={testId}
      data-auto-rotate={spinning ? 'true' : 'false'}
      data-emphasis={emphasis}
      className={cn(
        'overflow-hidden',
        bare
          ? 'bg-transparent'
          : 'rounded-landing-card border border-landing-line bg-landing-card',
        bare ? '' : emphasis === 'stage' ? 'shadow-landing-stage' : 'shadow-landing-card',
        className,
      )}
    >
      {showHeader ? (
        <div className="flex items-center justify-between gap-3 px-4 pt-4">
          <span className="inline-flex items-center gap-2 text-landing-meta font-medium tracking-[0.18em] text-muted-foreground uppercase">
            <span className="landing-pulse size-1.5 rounded-full bg-primary" />
            {label}
          </span>
          {showViewToggle ? (
            <div
              role="tablist"
              aria-label="预览视图"
              className="inline-flex rounded-full border border-landing-line p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={view === '2d'}
                onClick={() => setView('2d')}
                className={`inline-flex h-11 items-center rounded-full px-3 text-xs transition-colors md:h-8 ${
                  view === '2d'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                2D 轴测
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === '3d'}
                onClick={open3d}
                className={`inline-flex h-11 items-center rounded-full px-3 text-xs transition-colors md:h-8 ${
                  view === '3d'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                3D 视图
              </button>
            </div>
          ) : (
            <span className="hidden items-center gap-1.5 text-landing-meta text-muted-foreground md:inline-flex">
              <Rotate3d className="size-3.5" aria-hidden="true" />
              自动旋转 · 可拖动
            </span>
          )}
        </div>
      ) : null}

      {showTemplates && onTemplateChange ? (
        <div
          role="group"
          aria-label="结构模板"
          className="mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 md:flex-wrap md:overflow-visible"
        >
          {PALLET_TEMPLATE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={template === option.value}
              onClick={() => onTemplateChange(option.value)}
              className={`inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-xs transition-colors md:h-8 md:px-3 ${
                template === option.value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-landing-line text-muted-foreground hover:border-primary/40 hover:text-foreground'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}

      <div
        className={`relative w-full overflow-hidden ${
          showHeader ? 'mt-3' : 'mt-0'
        } ${bare ? 'bg-transparent' : 'bg-landing-canvas'} ${
          show3d ? (bare ? 'landing-stage-contact' : 'landing-stage-floor') : ''
        } ${stageClassName}`}
      >
        {show3d && !bare ? (
          <div className="landing-stage-grid pointer-events-none absolute inset-0" aria-hidden="true" />
        ) : null}

        {show3d ? (
          <Stage3D
            geometry={demo.geometry}
            autoRotate={spinning}
            onFallback={() => {
              setFallback(true);
              setView('2d');
            }}
          />
        ) : (
          <div aria-label={`${productName}二维轴测图`} className="h-full w-full">
            <DrawingView2D
              geometry={demo.geometry}
              view="iso"
              selectedIndex={-1}
              mini
              viewBox={{ x: 0, y: 0, width: 1000, height: 640 }}
            />
          </div>
        )}

        {show3d ? (
          <div className="pointer-events-none absolute inset-4 hidden md:block" aria-hidden="true">
            <span className="absolute left-0 top-0 border-l border-t border-foreground/15 pl-2 pt-1 font-mono text-landing-meta tabular-nums text-foreground/55">
              长 {demo.geometry.L} mm
            </span>
            <span className="absolute bottom-0 left-0 border-b border-l border-foreground/15 pb-1 pl-2 font-mono text-landing-meta tabular-nums text-foreground/55">
              宽 {demo.geometry.W} mm
            </span>
            <span className="absolute right-0 top-1/2 -translate-y-1/2 border-r border-foreground/15 pr-2 font-mono text-landing-meta tabular-nums text-foreground/55">
              高 {demo.geometry.H} mm
            </span>
          </div>
        ) : null}

        {!show3d && !fallback && !isDesktop ? (
          <button
            type="button"
            onClick={open3d}
            className="absolute bottom-3 left-1/2 inline-flex h-11 -translate-x-1/2 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover md:hidden"
          >
            <Play className="size-4" aria-hidden="true" />
            看 3D
          </button>
        ) : null}

        {fallback ? (
          <p className="absolute inset-x-3 bottom-3 rounded-md border border-landing-line bg-landing-surface px-3 py-2 text-center text-xs text-foreground">
            当前浏览器不支持 3D，已切换为轴测图。
          </p>
        ) : null}
      </div>

      {showStats ? (
        <dl className="grid grid-cols-2 gap-px border-t border-landing-line bg-landing-line text-center md:grid-cols-4">
          <div className="bg-landing-card px-2 py-2.5">
            <dt className="text-landing-meta text-muted-foreground">外形尺寸</dt>
            <dd className="mt-0.5 font-mono text-xs tabular-nums text-foreground">
              {demo.geometry.L} × {demo.geometry.W} × {demo.geometry.H} mm
            </dd>
          </div>
          <div className="bg-landing-card px-2 py-2.5">
            <dt className="text-landing-meta text-muted-foreground">净体积</dt>
            <dd className="mt-0.5 font-mono text-xs tabular-nums text-foreground">
              {formatDemoNumber(demo.bom.netVolumeM3, 3)} m³
            </dd>
          </div>
          <div className="bg-landing-card px-2 py-2.5">
            <dt className="text-landing-meta text-muted-foreground">重量</dt>
            <dd className="mt-0.5 font-mono text-xs tabular-nums text-foreground">
              {formatDemoNumber(demo.bom.weightKg, 1)} kg
            </dd>
          </div>
          <div className="bg-landing-card px-2 py-2.5">
            <dt className="text-landing-meta text-muted-foreground">构件数</dt>
            <dd className="mt-0.5 font-mono text-xs tabular-nums text-foreground">
              {demo.geometry.pieces.length} 件
            </dd>
          </div>
        </dl>
      ) : null}
    </div>
  );
}
