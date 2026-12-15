# NexBill — Multi-Sector Billing SaaS

Production-ready, multi-tenant, multi-sector billing, inventory, branch management, and subscription metering SaaS built with **Next.js 16 App Router**, **TypeScript**, **Tailwind CSS**, **PostgreSQL**, and **Prisma ORM**.

## Architecture Hierarchy

`Super Admin` → `Client / Business Owner` (`Tenant`) → `Shops` → `Branches` → `Employees`

- **7 Configurable Business Sectors**: `RETAIL`, `PHARMACY`, `RESTAURANT`, `ELECTRONICS`, `WHOLESALE`, `SERVICES`, `TEXTILE`.
- **Server-Enforced Isolation & Quotas**: Every API route enforces authenticated session revocation, role & granular permissions, branch-level employee isolation, `EXPIRED` read-only enforcement, and subscription quota/overage checks.
- **Security**: `bcryptjs` password hashing, `jose` HS256 JWT + DB `Session` table (`tokenHash`), login rate limiting, RFC 6238 TOTP MFA for Super Admin, first-login forced password reset, and immutable `AuditLog` entries.

## Local Setup

1. Copy `.env.example` to `.env` and fill in `DATABASE_URL` and `AUTH_SECRET` (do not commit `.env`).
2. Ensure PostgreSQL (`billing-postgres` on port `5435`) is running:
   ```bash
   docker compose up -d
   ```
3. Install dependencies, run migrations, and seed sample data:
   ```bash
   npm install
   npx prisma migrate dev
   npm run db:seed
   ```
4. Start development or production server on port `3200`:
   ```bash
   npm run dev
   # or
   npm run build && npm run start
   ```

## Seeded Test Accounts

| Role | Email | Password | Scope |
| --- | --- | --- | --- |
| Super Admin | `superadmin@nexbill.io` | `Admin@12345` | Full platform console |
| Client Owner (Retail + Wholesale) | `owner@metromart.io` | `Owner@12345` | MetroMart Retail Group |
| Branch Cashier | `cashier@metromart.io` | `Staff@12345` | `BLR-KRM` branch only |
| Client Owner (Pharmacy) | `owner@medcare.io` | `Owner@12345` | MedCare Pharmacy Chain |
| Client Owner (Restaurant) | `owner@spicegarden.io` | `Owner@12345` | SpiceGarden Kitchens |
| Client Owner (Electronics) | `owner@volttech.io` | `Owner@12345` | VoltTech Electronics |
| Client Owner (Textile) | `owner@kanchisilks.io` | `Owner@12345` | Kanchipuram Silks & Apparel |
| Client Owner (Services Trial) | `owner@apexconsult.io` | `Owner@12345` | Apex Consulting & Co |

## Verification & Documentation

- API reference: [API_DOCS.md](./API_DOCS.md)
- Type check: `npx tsc --noEmit`
- Lint: `npm run lint`
- Integration tests: `npm test`
- E2E HTTP suite: `npx tsx tests/http-e2e.ts`
