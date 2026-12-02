-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('INVOICE_OVERDUE', 'BILL_DUE_SOON', 'BUDGET_EXCEEDED', 'BUDGET_WARNING', 'LOW_CASH', 'INVITATION_RECEIVED', 'MEMBER_JOINED', 'ROLE_CHANGED', 'MEMBER_REMOVED', 'DATA_EXPORTED', 'ORG_DELETION_SCHEDULED', 'ORG_DELETION_CANCELLED');

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "deletion_requested_by_id" UUID,
ADD COLUMN     "deletion_scheduled_for" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "organization_id" UUID,
    "type" "NotificationType" NOT NULL,
    "params" JSONB NOT NULL DEFAULT '{}',
    "link" TEXT,
    "dedupe_key" TEXT,
    "read_at" TIMESTAMPTZ(3),
    "emailed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "user_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "email" BOOLEAN NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("user_id","type")
);

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE INDEX "notifications_organization_id_idx" ON "notifications"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_user_id_dedupe_key_key" ON "notifications"("user_id", "dedupe_key");

-- CreateIndex
CREATE INDEX "organizations_deletion_scheduled_for_idx" ON "organizations"("deletion_scheduled_for");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Suppression définitive d'une organisation (CDC §9).
-- Les protections (journal d'audit en ajout seul, transactions et documents non supprimables)
-- restent absolues, sauf pendant la purge d'UNE organisation : la transaction de purge pose
-- SET LOCAL financepilot.purge_organization_id = '<id>' et seules les lignes de cette
-- organisation peuvent alors être supprimées (jamais modifiées).
-- ---------------------------------------------------------------------------

CREATE FUNCTION fp_purging_organization(org_id uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT org_id IS NOT NULL
    AND coalesce(current_setting('financepilot.purge_organization_id', true), '') = org_id::text;
$$;

CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND fp_purging_organization(OLD."organization_id") THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'audit_logs est en ajout seul : % interdit', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE OR REPLACE FUNCTION transactions_protect_finalized() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" <> 'DRAFT' AND NOT fp_purging_organization(OLD."organization_id") THEN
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

CREATE OR REPLACE FUNCTION documents_protect_issued() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."lifecycle" <> 'DRAFT' AND NOT fp_purging_organization(OLD."organization_id") THEN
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
