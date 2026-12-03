import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { AppQueryProvider } from '@/components/providers/query-provider';

// 品牌西文字体（技术方案 §7.1）：Geist 可变字体以本地文件随包发布，
// 不引入在线字体服务；变量由 tokens.css 的 --mcc-font-sans 引用，中文继续走系统字体栈。
const brandSans = localFont({
  src: './fonts/Geist-Variable.woff2',
  variable: '--font-brand-sans',
  weight: '100 900',
  display: 'swap',
});

export const metadata: Metadata = {
  title: '合拍',
  description: '合拍 · 一个平台，装下每家企业自己的流程',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  return (
    // 租户主题由后台 / 移动布局的内联脚本在水合前写入 <html data-tenant-theme>，
    // 根布局 HTML 本身不带该属性；抑制该元素上的属性水合告警（主题行为不变）。
    <html lang="zh-CN" className={brandSans.variable} suppressHydrationWarning>
      <body className="bg-bg text-fg">
        <AppQueryProvider>{children}</AppQueryProvider>
      </body>
    </html>
  );
}
