// 落地页表面系统（design/落地页.md §5）：内容卡与可交互卡共用一套圆角、描边与阴影。
// 取值全部来自 packages/tokens 映射出的工具类，组件不写具体色值或阴影。
export const landingCard =
  'rounded-landing-card border border-landing-line bg-landing-card shadow-landing-card';

export const landingCardInteractive = `${landingCard} transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-landing-card-hover motion-reduce:transition-none motion-reduce:hover:translate-y-0`;
