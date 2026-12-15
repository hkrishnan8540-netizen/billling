-- Add client-based shop, branch, and employee limits on Tenant (-1 = Unlimited)
ALTER TABLE "Tenant" ADD COLUMN     "maxBranches" INTEGER NOT NULL DEFAULT -1,
ADD COLUMN     "maxEmployees" INTEGER NOT NULL DEFAULT -1,
ADD COLUMN     "maxShops" INTEGER NOT NULL DEFAULT -1;

-- Preserve existing client quotas from prior TenantSubscription / SubscriptionPlan configuration
UPDATE "Tenant" t
SET
  "maxShops" = COALESCE(ts."customMaxShops", sp."maxShops", -1),
  "maxBranches" = COALESCE(ts."customMaxBranches", sp."maxBranches", -1),
  "maxEmployees" = COALESCE(ts."customMaxEmployees", sp."maxEmployees", -1)
FROM "TenantSubscription" ts
JOIN "SubscriptionPlan" sp ON sp."id" = ts."planId"
WHERE ts."tenantId" = t."id";

-- Remove shop, branch, and employee limits/overages from SubscriptionPlan (now purely duration + metered invoices/products/storage)
ALTER TABLE "SubscriptionPlan" DROP COLUMN "maxBranches",
DROP COLUMN "maxEmployees",
DROP COLUMN "maxShops",
DROP COLUMN "overageBranchPrice",
DROP COLUMN "overageEmployeePrice",
DROP COLUMN "overageShopPrice";

-- Remove shop, branch, and employee custom overrides from TenantSubscription (now stored directly on Tenant)
ALTER TABLE "TenantSubscription" DROP COLUMN "customMaxBranches",
DROP COLUMN "customMaxEmployees",
DROP COLUMN "customMaxShops";
