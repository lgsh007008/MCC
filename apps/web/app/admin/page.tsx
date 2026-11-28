'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  currentExtensions,
  currentFeatures,
  currentPermissions,
  useAuthSessionVersion,
} from '@/lib/auth/session';
import { landingPath } from '@/lib/nav';

// 通用首页（ADR-017）：按当前账号可见的扩展菜单落到第一个模块；
// 一个模块都没有时显示空态，等平台运营登记扩展（自助注册租户的默认形态）。
// 会话只存内存、整页加载后由壳层静默刷新恢复，因此要等 sessionVersion 变化后再判定，
// 否则首次渲染读到 null 会误判成「无扩展」。
export default function AdminHomePage() {
  const router = useRouter();
  const sessionVersion = useAuthSessionVersion();
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    const extensions = currentExtensions();
    if (extensions === null) {
      return;
    }
    const target = landingPath(
      currentPermissions(),
      currentFeatures(),
      extensions,
    );
    if (target && target !== '/admin') {
      router.replace(target);
      return;
    }
    setEmpty(true);
  }, [router, sessionVersion]);

  if (!empty) {
    return <div className="p-7 text-sm text-muted-foreground">正在加载…</div>;
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-7 text-center">
      <p className="text-base font-medium">尚未开通业务模块</p>
      <p className="text-sm text-muted-foreground">
        请联系平台运营为您的企业开通所需模块；开通后重新登录即可使用。
      </p>
    </div>
  );
}
