-- CreateEnum
CREATE TYPE "CounterpartyKind" AS ENUM ('CUSTOMER', 'SUPPLIER');

-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('INVOICE', 'BILL');

-- CreateEnum
CREATE TYPE "DocumentLifecycle" AS ENUM ('DRAFT', 'ISSUED', 'CANCELLED');

-- AlterTable
ALTER TABLE "transactions" ADD COLUMN     "counterparty_id" UUID;

-- CreateTable
CREATE TABLE "counterparties" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "kind" "CounterpartyKind" NOT NULL,
    "name" CITEXT NOT NULL,
    "contact_name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "tax_id" TEXT,
    "payment_terms_days" SMALLINT,
    "notes" TEXT,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "counterparties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "counterparty_id" UUID,
    "reference" CITEXT,
    "issue_date" DATE NOT NULL,
    "due_date" DATE NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "subtotal" DECIMAL(19,4) NOT NULL,
    "tax_rate" DECIMAL(5,2) NOT NULL,
    "tax_amount" DECIMAL(19,4) NOT NULL,
    "total" DECIMAL(19,4) NOT NULL,
    "paid_amount" DECIMAL(19,4) NOT NULL DEFAULT 0,
    "category_id" UUID,
    "description" TEXT,
    "lifecycle" "DocumentLifecycle" NOT NULL DEFAULT 'DRAFT',
    "issued_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "cancel_reason" TEXT,
    "created_by_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "transaction_id" UUID NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "counterparties_organization_id_id_key" ON "counterparties"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "counterparties_organization_id_kind_name_key" ON "counterparties"("organization_id", "kind", "name");

-- CreateIndex
CREATE INDEX "documents_organization_id_kind_issue_date_idx" ON "documents"("organization_id", "kind", "issue_date" DESC);

-- CreateIndex
CREATE INDEX "documents_organization_id_kind_lifecycle_due_date_idx" ON "documents"("organization_id", "kind", "lifecycle", "due_date");

-- CreateIndex
CREATE INDEX "documents_organization_id_counterparty_id_idx" ON "documents"("organization_id", "counterparty_id");

-- CreateIndex
CREATE UNIQUE INDEX "documents_organization_id_id_key" ON "documents"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_transaction_id_key" ON "payments"("transaction_id");

-- CreateIndex
CREATE INDEX "payments_organization_id_document_id_idx" ON "payments"("organization_id", "document_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_organization_id_transaction_id_key" ON "payments"("organization_id", "transaction_id");

-- CreateIndex
CREATE INDEX "transactions_organization_id_counterparty_id_idx" ON "transactions"("organization_id", "counterparty_id");

-- CreateIndex
CREATE UNIQUE INDEX "transactions_organization_id_id_key" ON "transactions"("organization_id", "id");

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_organization_id_counterparty_id_fkey" FOREIGN KEY ("organization_id", "counterparty_id") REFERENCES "counterparties"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "counterparties" ADD CONSTRAINT "counterparties_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_organization_id_counterparty_id_fkey" FOREIGN KEY ("organization_id", "counterparty_id") REFERENCES "counterparties"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "categories"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_document_id_fkey" FOREIGN KEY ("organization_id", "document_id") REFERENCES "documents"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_organization_id_transaction_id_fkey" FOREIGN KEY ("organization_id", "transaction_id") REFERENCES "transactions"("organization_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;


-- ---------------------------------------------------------------------------
-- Contraintes complémentaires (non exprimables dans le schéma Prisma)
-- ---------------------------------------------------------------------------
ALTER TABLE "documents"
  ADD CONSTRAINT "documents_amounts_check" CHECK (
    "subtotal" >= 0 AND "tax_amount" >= 0 AND "total" = "subtotal" + "tax_amount"
    AND "tax_rate" BETWEEN 0 AND 100
  ),
  ADD CONSTRAINT "documents_paid_check" CHECK ("paid_amount" >= 0 AND "paid_amount" <= "total"),
  ADD CONSTRAINT "documents_dates_check" CHECK ("due_date" >= "issue_date"),
  ADD CONSTRAINT "documents_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "documents_lifecycle_fields_check" CHECK (
    ("lifecycle" = 'DRAFT' OR "issued_at" IS NOT NULL OR "lifecycle" = 'CANCELLED')
    AND (("lifecycle" = 'CANCELLED') = ("cancelled_at" IS NOT NULL AND "cancel_reason" IS NOT NULL))
  );

ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_positive_check" CHECK ("amount" > 0);

-- Un document émis ou annulé garde ses montants, sa devise, son tiers et sa date d'émission ;
-- il ne se supprime pas (il s'annule).
CREATE FUNCTION documents_protect_issued() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."lifecycle" <> 'DRAFT' THEN
      RAISE EXCEPTION 'Document % (%) : suppression interdite, utiliser l''annulation', OLD."id", OLD."lifecycle"
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD."lifecycle" = 'CANCELLED' AND NEW."lifecycle" <> 'CANCELLED' THEN
    RAISE EXCEPTION 'Document % annulé : il ne peut pas être rétabli', OLD."id"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  IF OLD."lifecycle" <> 'DRAFT' AND (
    NEW."lifecycle" = 'DRAFT'
    OR NEW."kind" IS DISTINCT FROM OLD."kind"
    OR NEW."counterparty_id" IS DISTINCT FROM OLD."counterparty_id"
    OR NEW."issue_date" IS DISTINCT FROM OLD."issue_date"
    OR NEW."currency" IS DISTINCT FROM OLD."currency"
    OR NEW."subtotal" IS DISTINCT FROM OLD."subtotal"
    OR NEW."tax_rate" IS DISTINCT FROM OLD."tax_rate"
    OR NEW."tax_amount" IS DISTINCT FROM OLD."tax_amount"
    OR NEW."total" IS DISTINCT FROM OLD."total"
  ) THEN
    RAISE EXCEPTION 'Document % émis : ses montants et son tiers sont figés', OLD."id"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER documents_protect_issued
  BEFORE UPDATE OR DELETE ON "documents"
  FOR EACH ROW EXECUTE FUNCTION documents_protect_issued();
