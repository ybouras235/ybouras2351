-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('INCOME', 'EXPENSE', 'TRANSFER', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "TransactionDirection" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('DRAFT', 'VALIDATED', 'VOIDED');

-- CreateEnum
CREATE TYPE "TransactionSource" AS ENUM ('MANUAL', 'IMPORT', 'INTEGRATION');

-- CreateTable
CREATE TABLE "transactions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(19,4) NOT NULL,
    "direction" "TransactionDirection" NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "type" "TransactionType" NOT NULL,
    "category_id" UUID,
    "external_ref" TEXT,
    "status" "TransactionStatus" NOT NULL DEFAULT 'DRAFT',
    "source" "TransactionSource" NOT NULL DEFAULT 'MANUAL',
    "transfer_group_id" UUID,
    "dedup_hash" TEXT NOT NULL,
    "void_reason" TEXT,
    "validated_at" TIMESTAMPTZ(3),
    "validated_by_id" UUID,
    "voided_at" TIMESTAMPTZ(3),
    "voided_by_id" UUID,
    "created_by_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "transactions_organization_id_date_id_idx" ON "transactions"("organization_id", "date" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "transactions_organization_id_account_id_status_date_idx" ON "transactions"("organization_id", "account_id", "status", "date");

-- CreateIndex
CREATE INDEX "transactions_organization_id_category_id_idx" ON "transactions"("organization_id", "category_id");

-- CreateIndex
CREATE INDEX "transactions_organization_id_dedup_hash_idx" ON "transactions"("organization_id", "dedup_hash");

-- CreateIndex
CREATE INDEX "transactions_transfer_group_id_idx" ON "transactions"("transfer_group_id");

-- CreateIndex
CREATE INDEX "transactions_description_idx" ON "transactions" USING GIN ("description" gin_trgm_ops);

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_organization_id_account_id_fkey" FOREIGN KEY ("organization_id", "account_id") REFERENCES "financial_accounts"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_organization_id_category_id_fkey" FOREIGN KEY ("organization_id", "category_id") REFERENCES "categories"("organization_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- ---------------------------------------------------------------------------
-- Contraintes complémentaires (non exprimables dans le schéma Prisma)
-- ---------------------------------------------------------------------------
ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_amount_positive_check" CHECK ("amount" > 0),
  ADD CONSTRAINT "transactions_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$'),
  -- Le sens découle du type pour les revenus et les dépenses.
  ADD CONSTRAINT "transactions_direction_check" CHECK (
    ("type" <> 'INCOME' OR "direction" = 'IN') AND ("type" <> 'EXPENSE' OR "direction" = 'OUT')
  ),
  -- Un transfert est toujours une paire liée, sans catégorie ; les autres types ne sont jamais liés.
  ADD CONSTRAINT "transactions_transfer_check" CHECK (
    ("type" = 'TRANSFER') = ("transfer_group_id" IS NOT NULL)
    AND ("type" NOT IN ('TRANSFER', 'ADJUSTMENT') OR "category_id" IS NULL)
  ),
  ADD CONSTRAINT "transactions_status_fields_check" CHECK (
    ("status" <> 'VALIDATED' OR "validated_at" IS NOT NULL)
    AND (("status" = 'VOIDED') = ("voided_at" IS NOT NULL AND "void_reason" IS NOT NULL))
  );

-- Une transaction validée ou annulée ne disparaît jamais et ses données financières sont figées :
-- seule l'annulation d'une transaction validée est permise (CDC §8.1).
CREATE FUNCTION transactions_protect_finalized() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" <> 'DRAFT' THEN
      RAISE EXCEPTION 'Transaction % (%) : suppression interdite, utiliser l''annulation', OLD."id", OLD."status"
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD."status" = 'VOIDED' THEN
    RAISE EXCEPTION 'Transaction % annulée : modification interdite', OLD."id"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  IF OLD."status" = 'VALIDATED' AND (
    NEW."status" NOT IN ('VALIDATED', 'VOIDED')
    OR NEW."account_id" IS DISTINCT FROM OLD."account_id"
    OR NEW."date" IS DISTINCT FROM OLD."date"
    OR NEW."amount" IS DISTINCT FROM OLD."amount"
    OR NEW."direction" IS DISTINCT FROM OLD."direction"
    OR NEW."currency" IS DISTINCT FROM OLD."currency"
    OR NEW."type" IS DISTINCT FROM OLD."type"
    OR NEW."category_id" IS DISTINCT FROM OLD."category_id"
    OR NEW."description" IS DISTINCT FROM OLD."description"
    OR NEW."transfer_group_id" IS DISTINCT FROM OLD."transfer_group_id"
  ) THEN
    RAISE EXCEPTION 'Transaction % validée : seules les annulations sont permises', OLD."id"
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER transactions_protect_finalized
  BEFORE UPDATE OR DELETE ON "transactions"
  FOR EACH ROW EXECUTE FUNCTION transactions_protect_finalized();
