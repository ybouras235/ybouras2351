-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "low_cash_threshold" DECIMAL(19,4);


ALTER TABLE "organizations" ADD CONSTRAINT "organizations_low_cash_threshold_positive" CHECK ("low_cash_threshold" IS NULL OR "low_cash_threshold" >= 0);
