import Link from 'next/link';
import { HandshakeIcon, ShieldCheck, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

// 联合运营（伙伴模式）（product/落地页.md R-005 第 8 项 / design/落地页.md §6）：
// 上下相邻区块都是卡片，这里刻意不用卡片：分区细线 + 标题与副标题 + 三栏平铺分工。
const ROLES = [
  { icon: ShieldCheck, title: '系统与运维', value: '由我们负责' },
  { icon: Users, title: '客户与经营', value: '由你负责' },
  { icon: HandshakeIcon, title: '分工与商务', value: '双方约定' },
] as const;

export function HomePartner(): React.ReactElement {
  return (
    <section id="partner" className="border-t border-landing-line bg-background">
      <div className="mx-auto w-full max-w-6xl px-5 py-14 md:px-8 md:py-20">
        <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">联合运营（伙伴模式）</h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
          如果你希望自己的产品可以对外销售，或分享给更多客户，可以按伙伴模式联合运营。
        </p>

        <div className="mt-8 grid grid-cols-1 md:mt-10 md:grid-cols-3">
          {ROLES.map((role, index) => {
            const Icon = role.icon;
            return (
              <div
                key={role.title}
                className={cn(
                  'flex flex-col gap-1 py-4',
                  index > 0
                    ? 'border-t border-landing-line md:border-l md:border-t-0 md:py-0 md:pl-8'
                    : 'md:py-0 md:pr-8',
                )}
              >
                <p className="flex items-center gap-2 text-base font-medium text-foreground">
                  <Icon className="size-[18px] shrink-0 text-link" aria-hidden="true" />
                  {role.title}
                </p>
                <p className="pl-[26px] text-sm leading-6 text-muted-foreground">{role.value}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 text-sm text-muted-foreground md:mt-8">
          <span>具体开通方式与商务条款单独沟通。</span>
          <Link
            href="#contact"
            className="font-medium text-link underline-offset-4 hover:underline"
          >
            聊聊联合运营 →
          </Link>
        </div>
      </div>
    </section>
  );
}
