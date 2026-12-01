-- 资金流水账户名快照：历史流水保留登记当时的账户名称（product/finance.md R-财务-002）。
ALTER TABLE "finance_cash_entries"
  ADD COLUMN "account_name" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "to_account_name" TEXT NOT NULL DEFAULT '';

UPDATE "finance_cash_entries" AS e
SET "account_name" = a."name"
FROM "finance_accounts" AS a
WHERE e."account_id" = a."id";

UPDATE "finance_cash_entries" AS e
SET "to_account_name" = a."name"
FROM "finance_accounts" AS a
WHERE e."to_account_id" = a."id";
