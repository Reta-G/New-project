# Zelalem Beer and Beverage Distribution ERP

ERP MVP for procurement, inventory, sales, delivery, accounting, and reporting in a beverage distribution business.

## Why This Stack

- `NestJS + Prisma + PostgreSQL`: transactional consistency, modular growth, and a clean fit for financial and stock workflows.
- `Next.js + Tailwind + Zustand`: fast operator-facing UI, lightweight state for quick sale and offline queueing, and a scalable frontend structure.
- `JWT + role guards`: simple access control for Admin, Manager, and Sales users, with Admin responsible for creating managers and sales accounts.
- `pdf-lib`: portable server-side PDF generation without a browser dependency.

## Project Structure

```text
.
|-- apps
|   |-- api
|   |   |-- prisma
|   |   `-- src
|   |       |-- accounting
|   |       |-- auth
|   |       |-- closing
|   |       |-- common
|   |       |-- dashboard
|   |       |-- expenses
|   |       |-- inventory
|   |       |-- logistics
|   |       |-- procurement
|   |       |-- reporting
|   |       `-- sales
|   `-- web
|       |-- app
|       |-- components
|       |-- lib
|       `-- store
|-- .env.example
|-- docker-compose.yml
`-- package.json
```

## Implemented Modules

- `Auth`: JWT login plus role-guarded routes
- `Team Access`: admin-driven creation of manager and sales users
- `Inventory`: products, stock movements, and reconciliation adjustments
- `Procurement`: supplier directory, GRN creation, partial supplier payments
- `Sales`: wholesale or retail sales, receivables, and delivery assignment
- `Expenses`: vehicle, labour, wage, and operating cost capture with correction notes
- `Accounting`: account balances, cash summary, receivables/payables aging, and cash flow recording
- `Logistics`: delivery status tracking and route grouping
- `Closing`: end-of-day close plus editable closing summaries with audit notes
- `Reporting`: daily, weekly, inventory, sales, expense, and PDF output shown in-system and downloadable

## API Surface

- `POST /api/auth/login`
- `GET /api/auth/users`
- `POST /api/auth/users`
- `GET /api/dashboard`
- `GET|POST /api/inventory/products`
- `GET /api/inventory/movements`
- `POST /api/inventory/reconcile`
- `GET|POST /api/procurement/suppliers`
- `GET|POST /api/procurement/purchases`
- `PATCH /api/procurement/purchases/:id`
- `GET|POST /api/sales/customers`
- `GET|POST /api/sales`
- `GET /api/sales/receivables`
- `GET|POST /api/expenses`
- `PATCH /api/expenses/:id`
- `GET|POST /api/accounting/accounts`
- `GET /api/accounting/summary`
- `GET|POST /api/accounting/payments`
- `GET /api/accounting/receivables-aging`
- `GET /api/accounting/payables-aging`
- `GET /api/logistics/deliveries`
- `PATCH /api/logistics/deliveries/:id/status`
- `GET /api/closing`
- `POST /api/closing`
- `PATCH /api/closing/:id`
- `GET /api/reporting/daily`
- `GET /api/reporting/weekly`
- `GET /api/reporting/inventory`
- `GET /api/reporting/sales`
- `GET /api/reporting/expenses`
- `GET /api/reporting/daily/pdf`

## Data Model Highlights

- Products are tracked in base units so crate, pack, and bottle sales stay mathematically consistent.
- Sales, purchases, expenses, and account movements are wrapped in transactions to protect cash and stock integrity.
- `StockMovement` and `AuditLog` tables create a traceable history for adjustments, losses, and financial operations.
- `DailyClosing` locks business dates after close while still allowing controlled summary edits with an explicit edit reason in the audit log.
- ETB is the default currency, and the seed catalog is focused on Ethiopian beer, malt drinks, soft drinks, and water brands.

## Setup

1. Copy `.env.example` to `.env`.
2. Install dependencies with `npm install`.
3. Start PostgreSQL using `docker compose up -d postgres`.
4. Run `npm run db:generate`.
5. Run `npm run db:migrate`.
6. Run `npm run db:seed`.
7. Start the API with `npm run dev --workspace @zele/api`.
8. Start the web app with `npm run dev --workspace @zele/web`.
9. Or run both with `npm run dev`.

## Default Seed Login

- Email: `admin@zelalem.et`
- Password: `Password123!`

## Frontend MVP Screens

- Dashboard with sales, expense, cash, low-stock, overdue invoice, and delivery alerts
- Quick Sale page with fast operator entry and offline queue fallback
- Inventory, procurement, expenses, logistics, and reporting views
- Login page that stores the JWT locally for operator testing

## Verification

Dependencies were not installed in this environment, so Prisma generation, type-checking, and runtime validation still need to be run locally after `npm install`.
