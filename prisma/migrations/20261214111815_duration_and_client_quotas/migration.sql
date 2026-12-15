-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "BillingCycle" ADD VALUE 'QUARTERLY';
ALTER TYPE "BillingCycle" ADD VALUE 'HALF_YEARLY';
ALTER TYPE "BillingCycle" ADD VALUE 'CUSTOM';

-- AlterTable
ALTER TABLE "SubscriptionPlan" ADD COLUMN     "durationDays" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "halfYearlyPrice" DECIMAL(12,2),
ADD COLUMN     "quarterlyPrice" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "TenantSubscription" ADD COLUMN     "durationDays" INTEGER;
