# NexBill SaaS — REST API Documentation

All endpoints validate input with Zod, enforce authentication via HTTP-only signed JWT + PostgreSQL `Session` lookup, enforce tenant & branch isolation on the server, and record sensitive operations to `AuditLog`.

## Authentication & Security
- `POST /api/auth/login` — Rate-limited login (`email`, `password`, optional `totpCode` for Super Admin MFA). Returns `{ redirectTo }` (`/reset-password` if `mustResetPassword`, `/admin` for Super Admin, `/app` for tenant users).
- `POST /api/auth/logout` — Revokes active database session and clears cookie.
- `GET /api/auth/me` — Returns authenticated `SessionUser` + `TenantUsageSummary`.
- `POST /api/auth/reset-password` — Updates password and clears `mustResetPassword`.

## Super Admin Endpoints (`/api/admin/*`)
Requires `SUPER_ADMIN` role.
- `GET /api/admin/overview` — Platform KPIs, MRR, collected & overage revenue, sector breakdown, client usage summaries, recent audit logs.
- `GET / POST /api/admin/sectors` & `PATCH /api/admin/sectors/[id]` — Manage business sectors and configurable module flags.
- `GET / POST /api/admin/plans` & `PATCH /api/admin/plans/[id]` — Manage subscription plans, resource quotas, advanced features, and overage pricing.
- `GET / POST /api/admin/clients` & `GET / PATCH /api/admin/clients/[id]` — Onboard clients, assign sectors/modules, update client status.
- `POST /api/admin/clients/[id]/subscription` — Lifecycle & billing actions: `CHANGE_PLAN`, `RENEW`, `EXTEND`, `EXPIRE`, `SUSPEND`, `ACTIVATE`, `UPDATE_LIMITS`, `GENERATE_BILL`.
- `POST /api/admin/switch-tenant` — Explicit audited tenant switching (`tenantId` or `null` to exit).
- `GET / POST /api/admin/mfa` — Super Admin TOTP MFA setup (`INIT`, `ENABLE`, `DISABLE`).
- `GET / PATCH /api/admin/settings` — Platform-wide defaults.
- `GET /api/admin/audit-logs` — Searchable, paginated platform audit log trail.

## Tenant & Branch Endpoints (`/api/tenant/*`)
Requires tenant membership (or Super Admin in explicit audited support mode). Write endpoints reject `EXPIRED` tenants with `403 SUBSCRIPTION_EXPIRED` (read-only mode). Employees are restricted to `assignedBranches` and granted `permissions`.
- `GET / PATCH /api/tenant/profile` — Organization details, printing preference (`A4_STANDARD` / `THERMAL_80MM`), receipt footer, `onboardingCompleted`.
- `GET /api/tenant/usage` — Live usage meters, overage estimates, and subscription billing history.
- `GET / POST /api/tenant/upgrade-requests` — Request plan upgrade/renewal and approve usage overages.
- `GET / POST /api/tenant/shops` & `PATCH /api/tenant/shops/[id]` — Manage shops (enforces `maxShops`).
- `GET / POST /api/tenant/branches` & `PATCH /api/tenant/branches/[id]` — Manage branches (enforces `maxBranches`).
- `GET / POST /api/tenant/employees` & `PATCH /api/tenant/employees/[id]` — Manage staff, branch assignments, standard/custom roles, permissions (enforces `maxEmployees`).
- `GET / POST /api/tenant/custom-roles` — Create reusable custom permission roles.
- `GET / POST /api/tenant/products` & `PATCH /api/tenant/products/[id]` — Manage catalog with sector attributes (`size`/`color`/`variant`, batch/expiry/Rx, serial/warranty, wholesale tiers) (enforces `maxProducts`).
- `GET / POST /api/tenant/inventory` — Branch stock levels, movement ledger, adjustments (`IN`, `OUT`, `ADJUSTMENT`).
- `GET / POST /api/tenant/customers` & `PATCH /api/tenant/customers/[id]` — Customers, loyalty points, B2B credit limits.
- `GET / POST /api/tenant/suppliers` & `PATCH /api/tenant/suppliers/[id]` — Suppliers directory.
- `GET / POST /api/tenant/purchase-orders` — Create and receive POs into branch inventory.
- `GET / POST /api/tenant/invoices` — Issue sector-aware invoices or quotations (`isQuotation: true`), split payments (`payments: [...]`), automatic stock deduction, and idempotent `UsageEvent` metering (enforces `maxInvoicesPerMonth`).
- `GET / PATCH /api/tenant/invoices/[id]` — View receipt detail, update KOT status (`UPDATE_KOT`), convert quotation (`CONVERT_QUOTATION`), or cancel/refund with `creditNoteNumber` & stock restock (`REFUND`, `CANCEL`).
- `POST /api/tenant/invoices/[id]/payments` — Record partial/final payments.
- `GET / POST /api/tenant/expenses` — Branch expense tracking.
- `GET /api/tenant/reports` — Revenue, collections, tax, expenses, net profit estimate, top SKUs, low-stock & near-expiry alerts.
- `GET /api/tenant/audit-logs` — Tenant-scoped audit events.
