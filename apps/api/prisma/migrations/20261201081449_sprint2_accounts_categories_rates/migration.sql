-- CreateEnum
CREATE TYPE "FinancialAccountType" AS ENUM ('BANK', 'CASH', 'CARD', 'SAVINGS', 'OTHER');

-- CreateEnum
CREATE TYPE "CategoryKind" AS ENUM ('INCOME', 'EXPENSE');

-- CreateEnum
CREATE TYPE "PnlClass" AS ENUM ('REVENUE', 'COST_OF_SALES', 'OPERATING_EXPENSE', 'FINANCIAL', 'TAX', 'OTHER');

-- CreateTable
CREATE TABLE "financial_accounts" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" CITEXT NOT NULL,
    "type" "FinancialAccountType" NOT NULL,
    "institution" TEXT,
    "currency" CHAR(3) NOT NULL,
    "opening_balance" DECIMAL(19,4) NOT NULL,
    "opening_balance_date" DATE NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "financial_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "kind" "CategoryKind" NOT NULL,
    "name" CITEXT NOT NULL,
    "pnl_class" "PnlClass" NOT NULL,
    "parent_id" UUID,
    "color" CHAR(7) NOT NULL,
    "system_key" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exchange_rates" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "base_currency" CHAR(3) NOT NULL,
    "rate" DECIMAL(19,8) NOT NULL,
    "rate_date" DATE NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exchange_rates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "financial_accounts_organization_id_id_key" ON "financial_accounts"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "financial_accounts_organization_id_name_key" ON "financial_accounts"("organization_id", "name");

-- CreateIndex
CREATE INDEX "categories_organization_id_parent_id_idx" ON "categories"("organization_id", "parent_id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_organization_id_id_key" ON "categories"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "categories_organization_id_kind_name_key" ON "categories"("organization_id", "kind", "name");

-- CreateIndex
CREATE UNIQUE INDEX "categories_organization_id_system_key_key" ON "categories"("organization_id", "system_key");

-- CreateIndex
CREATE UNIQUE INDEX "exchange_rates_organization_id_currency_base_currency_rate__key" ON "exchange_rates"("organization_id", "currency", "base_currency", "rate_date");

-- AddForeignKey
ALTER TABLE "financial_accounts" ADD CONSTRAINT "financial_accounts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_organization_id_parent_id_fkey" FOREIGN KEY ("organization_id", "parent_id") REFERENCES "categories"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "exchange_rates" ADD CONSTRAINT "exchange_rates_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Contraintes complémentaires (non exprimables dans le schéma Prisma)
-- ---------------------------------------------------------------------------
ALTER TABLE "financial_accounts"
  ADD CONSTRAINT "financial_accounts_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$');

ALTER TABLE "categories"
  ADD CONSTRAINT "categories_color_check" CHECK ("color" ~ '^#[0-9a-f]{6}$'),
  ADD CONSTRAINT "categories_not_own_parent_check" CHECK ("parent_id" IS NULL OR "parent_id" <> "id"),
  -- Cohérence nature / classement dans le compte de résultat (arbitrage A4).
  ADD CONSTRAINT "categories_pnl_class_check" CHECK (
    ("kind" = 'INCOME' AND "pnl_class" IN ('REVENUE', 'FINANCIAL', 'OTHER'))
    OR ("kind" = 'EXPENSE' AND "pnl_class" IN ('COST_OF_SALES', 'OPERATING_EXPENSE', 'FINANCIAL', 'TAX', 'OTHER'))
  );

ALTER TABLE "exchange_rates"
  ADD CONSTRAINT "exchange_rates_rate_positive_check" CHECK ("rate" > 0),
  ADD CONSTRAINT "exchange_rates_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$' AND "base_currency" ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "exchange_rates_distinct_currencies_check" CHECK ("currency" <> "base_currency");
