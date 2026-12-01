-- 材料库：计价单位 + 单价 + 默认损耗率（product/包装设计.md R-009）。
-- 计价单位本期固定 m³（X-19：m² / 件价格数据未提供前不启用），原 price_per_m3 改名为 unit_price。
CREATE TYPE "packaging_pricing_unit" AS ENUM ('M3', 'M2', 'M', 'PIECE');

ALTER TABLE "packaging_materials"
  RENAME COLUMN "price_per_m3" TO "unit_price";

ALTER TABLE "packaging_materials"
  ADD COLUMN "pricing_unit" "packaging_pricing_unit" NOT NULL DEFAULT 'M3',
  ADD COLUMN "waste_pct" DECIMAL(5, 4) NOT NULL DEFAULT 0.08;
