# Saawariya — Premium Indian Ethnic-Fashion Commerce

Saawariya is a monorepo for a premium Indian ethnic-fashion storefront and its commerce API. The visual direction is editorial and understated: deep wine, warm ivory, antique gold, generous whitespace, elegant serif headlines, curated product imagery and restrained motion.

## Repository map

```text
saawariya/
├── apps/
│   ├── storefront/       # Next.js App Router storefront and admin UI
│   └── api/              # NestJS REST API, Prisma schema, migrations and seed
├── packages/             # Shared-package placeholders for future extraction
├── infra/docker/         # Local PostgreSQL and Redis
├── infra/deployment/     # Deployment notes
├── docs/                 # Architecture and phase handover guides
├── scripts/smoke-test.mjs
└── .github/workflows/ci.yml
```

## Requirements

- Node.js 22 LTS recommended (Node.js 20+ may work with dependency versions)
- npm 10+
- PostgreSQL installed and running locally (Docker is not required)

## 1. Configure environment files

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/storefront/.env.example apps/storefront/.env.local
```

Set a unique random `JWT_SECRET` in `apps/api/.env`. The sample value is a placeholder for local development only. The storefront API URL defaults to `http://localhost:4000/api/v1`.

Razorpay is optional for local work. For TEST MODE checkout, configure all three values in the API env: `RAZORPAY_KEY_ID` (must be a `rzp_test_` key for sandbox testing), `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. Configure the Razorpay webhook URL to `https://<your-public-api-host>/api/v1/payments/razorpay/webhook` when testing through a public staging URL, with `payment.captured` and `payment.failed` events enabled. The authenticated checkout verification endpoint is `POST /api/v1/payments/razorpay/verify`; it verifies the Checkout signature and retrieves final payment status from Razorpay before confirming an order. The webhook remains authoritative for asynchronous completion. Never expose the key secret or webhook secret to the browser.

## 2. Start PostgreSQL and install dependencies

Ensure the PostgreSQL Windows service is running and the `saawariya` database exists. You can create the database in pgAdmin 4 if needed.

```bash
npm install
npm run db:generate
npm run db:deploy
npm run db:seed
```

The initial PostgreSQL migration is checked into `apps/api/prisma/migrations`. Keep future migrations in version control. Use `npm run db:deploy` for applying already-reviewed migrations in deployment environments; do not use `prisma migrate dev` against production.

## 3. Start API and storefront

In terminal 1:

```bash
npm run dev:api
```

In terminal 2:

```bash
npm run dev:storefront
```

The development server writes its cache to `.next-dev`, separate from the `.next` production build, so local development on port 3001 does not overwrite the build served on port 3000.

- Storefront: `http://localhost:3000`
- API health: `http://localhost:4000/api/v1/health`
- Catalogue: `http://localhost:4000/api/v1/products`
- Staff operations: `http://localhost:3000/admin`
- Admin sign in: `http://localhost:3000/admin/login`
- Product administration: `http://localhost:3000/admin/products`
- Category management: `http://localhost:3000/admin/categories`
- Customer order management: `http://localhost:3000/admin/orders`
- Customer directory: `http://localhost:3000/admin/customers`
- Commerce analytics: `http://localhost:3000/admin/analytics`

Create a customer account at `/account`. Public registration cannot assign staff roles.

For the first administrator, run this from the project root in PowerShell, replacing the example with the intended admin email:

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL = 'admin@example.com'
npm run admin:bootstrap --workspace @saawariya/api
Remove-Item Env:BOOTSTRAP_ADMIN_EMAIL
```

The command prompts twice for a password without displaying input, hashes it with bcrypt, and creates an `ADMIN` only if no active admin exists and the email is unused. It refuses to promote existing accounts and makes no changes when an administrator already exists. The command is safe to rerun. Do not pass the password as a command-line argument or commit administrator credentials.

For an owner-authorized reset of an existing active ADMIN, run the following in an interactive terminal:

```powershell
npm run admin:reset-password --workspace @saawariya/api -- your-admin-email@gmail.com
```

The command prompts twice without echo, hashes the password with bcrypt, and conditionally updates only the matching active ADMIN's password hash. It cannot create accounts or change roles/status. Do not pass the password as an argument.

Sign in at `/admin/login`. The admin app stores one bearer token in tab-scoped `sessionStorage`; all admin pages use the same API client and session source, and the dashboard connects automatically. The layout and backend validate the current database role. A `401` or `403` clears the tab session and redirects to sign-in. Sign out clears that tab's token; JWTs are stateless, so an already-issued token copied elsewhere remains valid until expiry or the account is deactivated/demoted.

### Product image storage

The admin supports HTTPS image URLs and file uploads, previews, replacement, removal, primary-image selection, and ordering. Uploads are sent through the ADMIN/STAFF-protected API; the service-role key is read only by the API and is never sent to or configured in the storefront. The existing `ProductMedia` table stores uploaded image URLs, so this feature requires no schema migration.

Uploads require these API-only environment variables, supplied by the project owner:

- `SUPABASE_URL` — the Supabase project HTTPS URL.
- `SUPABASE_SERVICE_ROLE_KEY` — the private server-side storage credential.
- `SUPABASE_STORAGE_BUCKET` — the bucket name.

The configured bucket must permit public reads because the storefront stores and displays public image URLs. Do not put these values in `apps/storefront/.env.local` or any `NEXT_PUBLIC_*` variable. The API accepts JPEG, PNG, and WebP files up to 5 MiB each, verifies the file signature, and limits each product to 20 images. Uploads are stored under a product-specific UUID path. Removing/replacing an image updates the database reference before deleting a matching, unreferenced object owned by that product.

`apps/api/.env.example` documents the variable names only. No Supabase credentials or bucket have been configured or verified in this workspace; actual upload and retrieval require project-owner configuration.

### Store categories

The active customer-facing categories are database-managed and ordered as Designer Sarees (`designer-sarees`), Bollywood Lehenga (`bollywood-lehenga`), Designer Dresses (`designer-dresses`), Bridals (`bridals`), and Silk’s Museum (`silks-museum`). Legacy categories remain in PostgreSQL as inactive records to preserve product relationships. The confidently mapped sample products were moved from Sarees and Lehengas; products formerly in Kurtas and Occasion Wear remain linked to those inactive categories until an administrator confirms a better fit.

### Cart activity analytics

Cart activity reuses the existing authenticated `Cart`/`CartItem` records and browser-based guest cart. Guest events are queued locally and sent in batches; signing in merges eligible guest lines into the account cart without duplicating their add events. Checkout starts are recorded when the order is created, while purchases are counted only after COD confirmation or verified online capture.

The staff analytics page at `/admin/analytics` includes date-filtered cart additions/removals, checkout and purchase counts, conversion, product activity, and abandoned-cart totals. Abandonment is derived after 30 minutes by default, excludes empty carts and completed purchases, and does not count carts with an active payment reservation. Set `CART_ABANDONMENT_MINUTES` in `apps/api/.env` to an integer from 1 to 10080 to change the inactivity period; no separate abandonment worker or stored abandonment records are used.

## Useful commands

```bash
npm run build                 # Next.js production build
npm run build:api             # NestJS production build
npm run typecheck:storefront  # TypeScript check for storefront
npm run typecheck:api         # TypeScript check for API
npm run test:cart             # Cart activity, analytics and authorization tests
npm run test:smoke            # API smoke checks; API must already be running
npm run db:validate           # Prisma schema validation in API workspace
npm run admin:bootstrap --workspace @saawariya/api # One-time first-admin setup
```

## Current implementation

- Premium responsive storefront with catalogue-backed collection/product pages and demo fallback.
- Customer registration/login, JWT-protected account profile, saved-address APIs, persistent cart and wishlist APIs, customer order history, and cancellation for eligible unpaid/COD orders.
- Staff-protected product create/edit/archive/restore, category, variant, stock, HTTPS media-URL management, and optional Supabase file uploads with paginated search and customer-facing new-arrival tags.
- Staff order filters/details, customer contact and delivery details, forward-only fulfillment status updates (`CONFIRMED` → `PROCESSING` → `SHIPPED` → `DELIVERED`), and cancellation through the existing reservation/COD restoration rules. Captured online orders cannot be cancelled without a refund workflow.
- Staff customer directory and order history use privacy-limited fields; database-backed analytics separates captured-payment revenue, COD orders, pending orders/payments, bestsellers, low stock and daily paid sales.
- Server-side checkout pricing, stock reservations, COD orders, Razorpay order initialization, Checkout signature verification, provider-side final payment lookup, and signature-verified idempotent webhook processing. Payment attempts may fail and retry while the stock reservation remains active; cancellation and expiry release reservations. Late captures are flagged for manual reconciliation and never silently consume unreserved stock.
- Reservation-expiry worker and late-payment reconciliation flags. Late captures are **not automatically refunded**; they require manual reconciliation.
- Staff inventory adjustments, counter sales, audit events, operational metrics and Socket.IO events; dashboard uses live socket updates with polling fallback.
- Initial Prisma migration, seed data, API smoke script and CI workflow for builds.

## Known limitations — do not treat as production-ready yet

- Supabase upload code is implemented, but actual uploads require API-side configuration and have not been verified without owner-provided credentials and a public-read bucket.
- Admin cancellation does not refund captured online payments; those require support and payment-provider reconciliation.
- Returns, cancellation policy workflows, invoice generation, coupons/reviews, shipping-carrier tracking and email/SMS/WhatsApp notifications remain to be implemented.
- Tax is currently zero and shipping is a simple threshold/fee rule. Confirm real tax and shipping policies before live charging.
- The reservation expiry worker is a single-process timer. Multi-instance production should use a singleton worker/queue and monitoring.
- Set `RESERVATION_EXPIRY_WORKER_ENABLED=false` in `apps/api/.env` to disable both its startup sweep and timer during a regression session; it is enabled by default.
- Password reset, refresh-token rotation, MFA and distributed rate limiting are not implemented. The current rate limiter is in-memory and per process.
- The local cart persists in browser storage for guest UX and syncs with server endpoints for authenticated real catalogue products/variants. Demo fallback products cannot be checked out.
- Razorpay sandbox end-to-end verification is still required with all test credentials and a reachable webhook URL; never enable live credentials until sandbox payments, webhook retries, failure/cancellation, inventory, and duplicate delivery tests pass.

## Release gate

Before production, pass clean dependency install, frontend/API builds, migrations from an empty database, API smoke checks, authenticated cart/wishlist tests, staff authorization tests, COD checkout, Razorpay sandbox and webhook tests, duplicate/out-of-order event tests, reservation expiry tests, concurrent online/counter-sale tests, accessibility/mobile review, backup/restore rehearsal and staging end-to-end checkout.

See `docs/architecture.md` and `docs/phase-5-handover.md` for architecture and detailed handover notes.
