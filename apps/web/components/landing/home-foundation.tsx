'use client';

import * as React from 'react';
import {
  Database,
  GitBranch,
  LayoutDashboard,
  RefreshCw,
  ScrollText,
  Server,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { Reveal } from './reveal';

const FOUNDATIONS: Array<{
  no: string;
  title: string;
  keywords: string;
  description: string;
  icon: LucideIcon;
}> = [
  {
    no: '01',
    title: '数据与一致性',
    keywords: '数据库 · 事务 · 备份恢复',
    description: '数据不丢，多人同时用不互相覆盖。',
    icon: Database,
  },
  {
    no: '02',
    title: '账号与权限',
    keywords: '账号 · 角色 · 数据隔离',
    description: '谁能看、谁能改，接口层同样生效。',
    icon: Users,
  },
  {
    no: '03',
    title: '审计与留痕',
    keywords: '谁改的 · 改前是什么',
    description: '谁改了什么、改前是什么，都能查。',
    icon: ScrollText,
  },
  {
    no: '04',
    title: '异常与逆向',
    keywords: '作废 · 退货 · 回滚',
    description: '作废、退货、回滚、并发冲突都能处理。',
    icon: GitBranch,
  },
  {
    no: '05',
    title: '设计与交互',
    keywords: '组件规范 · 交互约定',
    description: '组件与操作一致，迭代后不走样。',
    icon: LayoutDashboard,
  },
  {
    no: '06',
    title: '部署与运维',
    keywords: '域名 · HTTPS · 监控',
    description: '域名、HTTPS、备份、监控有人管。',
    icon: Server,
  },
  {
    no: '07',
    title: '安全与性能',
    keywords: '敏感数据 · 真实数据量',
    description: '密码与敏感数据有保护，真实数据量下仍可用。',
    icon: ShieldCheck,
  },
  {
    no: '08',
    title: '可持续迭代',
    keywords: '迁移 · 兼容 · 回滚',
    description: '加字段、改状态、拆表有迁移与回滚。',
    icon: RefreshCw,
  },
];

export function HomeFoundation(): React.ReactElement {
  const [hovered, setHovered] = React.useState<number | null>(null);

  return (
    <section
      id="foundation"
      className="scroll-mt-24 border-t border-landing-line bg-background"
    >
      <div className="mx-auto w-full max-w-6xl px-5 py-16 md:px-8 md:py-24">
        <Reveal>
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
            缺的不是功能，是一套工程底座
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
            原型与正式系统之间，差的不是功能数量，而是八个上线前提。
          </p>
        </Reveal>

        {/* 2×4 积木（统一主色令牌 + 圆角令牌） */}
        <Reveal>
          <div className="mt-8 grid min-h-[360px] grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            {FOUNDATIONS.map((item, index) => {
              const Icon = item.icon;
              const isHovered = hovered === index;
              const isOther = hovered !== null && !isHovered;
              return (
                <button
                  key={item.no}
                  type="button"
                  onMouseEnter={() => setHovered(index)}
                  onMouseLeave={() => setHovered(null)}
                  className={`group relative flex min-h-[150px] flex-col justify-between overflow-hidden rounded-card-lg border p-4 text-left transition-all duration-300 md:p-5 ${
                    isHovered
                      ? 'border-primary/40 -translate-y-2 scale-[1.02] shadow-xl shadow-primary/10'
                      : isOther
                        ? 'border-landing-line/40 opacity-85 shadow-sm'
                        : 'border-landing-line/40 bg-landing-card shadow-sm hover:-translate-y-1 hover:shadow-md'
                  }`}
                >
                  {/* 主色底色层（hover 时加深） */}
                  <div
                    className={`pointer-events-none absolute inset-0 transition-colors duration-300 ${
                      isHovered ? 'bg-primary/10' : 'bg-primary/5'
                    }`}
                  />

                  {/* 积木顶部：编号 + 图标 */}
                  <div className="relative flex items-start justify-between">
                    <span className="font-mono text-sm font-bold tabular-nums text-foreground/40">
                      {item.no}
                    </span>
                    <span
                      className={`grid size-9 place-items-center rounded-md transition-colors md:size-10 ${
                        isHovered
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-white/60 text-primary'
                      }`}
                    >
                      <Icon className="size-4 md:size-[18px]" aria-hidden="true" />
                    </span>
                  </div>

                  {/* 积木底部：标题 + 常显关键词 + hover 换完整说明 */}
                  <div className="relative">
                    <h3 className="text-base font-semibold leading-tight text-foreground md:text-[17px]">
                      {item.title}
                    </h3>

                    <div className="relative mt-1.5 h-10">
                      <p
                        className={`absolute inset-0 text-xs leading-5 text-muted-foreground transition-opacity duration-300 ${
                          isHovered ? 'opacity-0' : 'opacity-100'
                        }`}
                      >
                        {item.keywords}
                      </p>
                      <p
                        className={`absolute inset-0 line-clamp-2 text-xs leading-5 text-muted-foreground transition-opacity duration-300 ${
                          isHovered ? 'opacity-100' : 'opacity-0'
                        }`}
                      >
                        {item.description}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
