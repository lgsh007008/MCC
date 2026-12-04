'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { DEFAULT_WOOD_PACKAGING_PREFIX } from '@/lib/landing/tenant-landing-constants';
import { Reveal } from './reveal';
import { WindowFrame } from './window-frame';

// 案例演示体积较大（含几何计算与 3D 渲染），按案例独立分包、仅客户端加载，
// 不拖慢首屏；两个案例都复用真实业务组件，交互与线上系统一致。

function DemoLoading(): React.ReactElement {
  return (
    <div className="flex h-full items-center justify-center bg-landing-canvas text-sm text-muted-foreground">
      正在加载交互演示…
    </div>
  );
}

const CaseGroupStandard = dynamic(
  () => import('./case-group-standard').then((module) => module.CaseGroupStandard),
  { ssr: false, loading: () => <DemoLoading /> },
);

const CasePackaging = dynamic(
  () => import('./case-packaging').then((module) => module.CasePackaging),
  { ssr: false, loading: () => <DemoLoading /> },
);

type CaseItem = {
  no: string;
  name: string;
  windowTitle: string;
  description: string;
  keywords: readonly string[];
  render: () => React.ReactElement;
};

const CASES: readonly CaseItem[] = [
  {
    no: '01',
    name: 'icourt',
    windowTitle: 'icourt · 团体标准管理',
    description: '从选题立项、项目台账、意见征集到参编单位与归口协会，一套系统管完团标全流程。',
    keywords: ['数据看板', '项目台账', '选题规划', '意见征集', '参编单位', '归口协会'],
    render: () => <CaseGroupStandard />,
  },
  {
    no: '02',
    name: '颂林包装',
    windowTitle: '颂林包装 · 包装设计',
    description: '参数化包装方案与单元，2D / 3D、图纸、料单与开料排版同源生成。',
    keywords: ['方案库', '八类单元', '2D / 3D', '图纸与料单', '开料排版'],
    render: () => <CasePackaging />,
  },
] as const;

// 02 案例的独立站点地址（product/落地页.md R-005）：
// 首页静态生成，构建期拿不到部署环境变量，故在浏览器按当前域名推导；
// NEXT_PUBLIC_WOOD_PACKAGING_TENANT_URL 可在构建期覆盖。
function resolvePackagingSiteUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_WOOD_PACKAGING_TENANT_URL?.trim();
  if (configured) {
    return configured;
  }
  const { hostname, protocol, port } = window.location;
  // 本地开发用 lvh.me 作为基域（与 playwright / server 的 TENANT_BASE_DOMAIN 一致）。
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1';
  const labels = hostname.split('.').filter(Boolean);
  if (!isLocal && labels.length < 2) {
    return null;
  }
  const baseDomain = isLocal ? 'lvh.me' : labels.slice(-2).join('.');
  const tenantHost = `${DEFAULT_WOOD_PACKAGING_PREFIX}.${baseDomain}`;
  return `${protocol}//${tenantHost}${port ? `:${port}` : ''}/`;
}

// 实际案例（product/落地页.md R-005 / design/落地页.md §6）：
// 顶部案例 tab；下方直接嵌入可交互的真实系统界面，访客可切换结构、视图与构件。
// 02 案例额外提供指向其租户落地页的入口，01 不提供。
export function HomeCases(): React.ReactElement {
  const [activeCase, setActiveCase] = React.useState(0);
  const [packagingSiteUrl, setPackagingSiteUrl] = React.useState<string | null>(null);
  const current = CASES[activeCase] ?? CASES[0]!;

  React.useEffect(() => {
    setPackagingSiteUrl(resolvePackagingSiteUrl());
  }, []);

  return (
    <section id="cases" className="scroll-mt-24 border-t border-landing-line bg-landing-section">
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">实际案例</h2>
        </Reveal>

        <div
          role="tablist"
          aria-label="实际案例"
          className="mt-8 flex gap-6 border-b border-landing-line"
        >
          {CASES.map((item, index) => (
            <button
              key={item.no}
              type="button"
              role="tab"
              aria-selected={activeCase === index}
              onClick={() => setActiveCase(index)}
              className={`relative -mb-px shrink-0 border-b-2 px-1 pb-3 pt-1 text-sm transition-colors ${
                activeCase === index
                  ? 'border-primary font-medium text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <span className="font-mono text-landing-meta tabular-nums">{item.no}</span>
              <span className="ml-2">{item.name}</span>
            </button>
          ))}
        </div>

        <div className="mt-4">
          <WindowFrame title={current.windowTitle}>
            <div
              key={current.no}
              data-testid="case-demo"
              className="landing-swap h-[560px] md:h-[720px]"
            >
              {current.render()}
            </div>
          </WindowFrame>

          <div className="mt-4 rounded-card-lg border border-landing-line/40 bg-landing-card p-5 shadow-soft md:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-sm tabular-nums text-muted-foreground">
                  {current.no}
                </span>
                <h3 className="text-xl font-semibold text-foreground">{current.name}</h3>
              </div>
              {current.no === '02' && packagingSiteUrl ? (
                <a
                  href={packagingSiteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm font-medium text-link underline-offset-4 hover:underline"
                >
                  查看独立站点 ↗
                </a>
              ) : null}
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {current.description}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {current.keywords.map((keyword) => (
                <span
                  key={keyword}
                  className="rounded-full border border-landing-line bg-background px-2.5 py-1 text-xs text-muted-foreground"
                >
                  {keyword}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
