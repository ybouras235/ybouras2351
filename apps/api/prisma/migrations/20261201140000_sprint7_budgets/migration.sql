-- CreateEnum
CREATE TYPE "BudgetPeriodicity" AS ENUM ('MONTHLY', 'QUARTERLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "BudgetStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');

-- CreateTable
CREATE TABLE "budgets" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "periodicity" "BudgetPeriodicity" NOT NULL,
    "start_date" DATE NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "BudgetStatus" NOT NULL DEFAULT 'DRAFT',
    "alert_threshold_percent" SMALLINT NOT NULL DEFAULT 90,
    "revision_of_id" UUID,
    "revision_number" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "activated_at" TIMESTAMPTZ(3),
    "archived_at" TIMESTAMPTZ(3),

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget_lines" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "budget_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "period_index" SMALLINT NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,

    CONSTRAINT "budget_lines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "budgets_organization_id_status_start_date_idx" ON "budgets"("organization_id", "status", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_organization_id_id_key" ON "budgets"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "budget_lines_budget_id_category_id_period_index_key" ON "budget_lines"("budget_id", "category_id", "period_index");

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_organization_id_revision_of_id_fkey" FOREIGN KEY ("organization_id", "revision_of_id") REFERENCES "budgets"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "budget_lines" ADD CONSTRAINT "budget_lines_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_lines" ADD CONSTRAINT "budget_lines_organization_id_budget_id_fkey" FOREIGN KEY ("organization_id", "budget_id") REFERENCES "budgets"("organization_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "budget_lines" ADD CONSTRAINT "budget_lines_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "categories"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;


-- Intégrité des budgets : montants positifs, périodes cohérentes, seuil d'alerte borné.
ALTER TABLE "budget_lines" ADD CONSTRAINT "budget_lines_amount_positive" CHECK ("amount" >= 0);
ALTER TABLE "budget_lines" ADD CONSTRAINT "budget_lines_period_range" CHECK ("period_index" BETWEEN 0 AND 11);
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_start_first_of_month" CHECK (EXTRACT(DAY FROM "start_date") = 1);
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_threshold_range" CHECK ("alert_threshold_percent" BETWEEN 50 AND 100);
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$');
