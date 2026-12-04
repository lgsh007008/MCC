import { redirect } from 'next/navigation';

// 注册页已下线（product/账号与权限.md R-005 / product/落地页.md R-004）：
// 对外不提供自助注册，访问统一回到登录页；服务端开通接口保留给平台 / 伙伴代开。
export default function RegisterPage(): never {
  redirect('/login');
}
