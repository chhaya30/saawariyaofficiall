# Phase 5 — integration and launch hardening

## Added in this stabilization pass

- Persistent cart and wishlist API routes protected by JWT.
- Account profile endpoint (`GET /api/v1/account/me`).
- Staff-only product catalogue list/create/update/archive API and a basic admin product screen.
- Storefront account registration/login, persistent local cart, API cart/wishlist hydration for authenticated users, checkout submission, COD and Razorpay Checkout.js launch.
- Customer order history connected to the API.
- Socket.IO client subscription in the operations dashboard with 30-second polling fallback.
- Initial Prisma migration, durable webhook event records, idempotent webhook retry handling, late-capture reconciliation marker, reservation expiry worker, and API smoke checks.
- CI workflow for dependency installation and production builds.

## Local setup

1. Install Node.js 22 LTS and Docker Desktop.
2. Copy `apps/api/.env.example` to `apps/api/.env` and `apps/storefront/.env.example` to `apps/storefront/.env.local`.
3. Set a unique random `JWT_SECRET` in the API env. Configure `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` with Razorpay test credentials for local payment verification. `RAZORPAY_WEBHOOK_SECRET` is needed only for webhook delivery and must match the Test Mode webhook secret.
4. Start services: `docker compose -f infra/docker/docker-compose.yml up -d`.
5. Install: `npm install`.
6. Generate client: `npm run db:generate`.
7. Apply migrations: `npm run db:migrate`.
8. Seed sample catalogue: `npm run db:seed`.
9. Start API: `npm run dev:api`.
10. Start storefront in a second terminal: `npm run dev:storefront`.
11. Run smoke checks against a running API: `npm run test:smoke`.

The first seeded products include a single Free Size variant. Product cards choose an available variant automatically; product details show actual variant sizes when available. Demo fallback products have no database variant and cannot be checked out.

## Important safety and production limitations

- The expiry worker is a single-process timer. In multi-instance production, move it to a singleton worker/queue and monitor failed sweeps.
- Late captured payments are recorded with `reconciliationRequired`; this repository does not automatically issue refunds. Operations staff must reconcile/refund them through the provider dashboard until a tested refund workflow exists.
- Checkout requires a UUID v4 idempotency key; reusing it for the same checkout returns the existing order, while a different payload is rejected. COD purchase analytics are recorded at order placement.
- A failed Razorpay payment attempt remains retryable and keeps its reservation. Customer cancellation or reservation expiry releases stock atomically; failed individual attempts do not.
- Tax is currently zero. The API uses a simple shipping threshold and fee; confirm business rules and tax treatment with an accountant before live charging.
- The product admin creates draft products and can publish/archive them. Full variant editing, category management, image upload/storage, customer address book, coupons, returns, invoices, shipping carrier integration and transactional email/SMS are not complete.
- Login uses email/password and JWT. Password reset, refresh-token rotation, MFA, rate limiting and abuse monitoring are not implemented; do not expose publicly without adding them.
- The localStorage cart is a responsive UX fallback. Authenticated server cart/wishlist APIs are synchronized where product and variant IDs are real database UUIDs; local demo products cannot sync.
- Razorpay webhook delivery is authoritative for order status. The browser callback does not confirm payment. Configure the webhook URL and secret in Razorpay's dashboard.
- CI is configured but has not run from this environment. `npm install` timed out here, so successful builds, migrations, live database behavior and payment flows remain unverified until the commands above pass locally or in CI.

## Release gate

Before production, pass clean frontend/API builds, migrations from an empty database, API smoke checks, authenticated cart/wishlist tests, staff authorization tests, checkout COD tests, Razorpay sandbox tests, duplicate/out-of-order webhook tests, reservation-expiry tests, concurrent purchase/counter-sale tests, accessibility/mobile review, backup/restore rehearsal, and staging end-to-end checkout.

## Added API routes

All routes below are prefixed with `/api/v1`.

| Method | Route | Access |
|---|---|---|
| GET | `/account/me` | Signed-in customer or staff |
| POST | `/orders/:id/cancel` | Order owner; captured online payments require manual support reconciliation |
| GET / POST | `/account/addresses` | Signed-in account owner |
| DELETE | `/account/addresses/:id` | Signed-in account owner; UUID validated |
| GET / POST / DELETE | `/cart`, `/cart/items`, `/cart/items/:id` | Signed-in customer |
| PATCH | `/cart/items/:id` | Signed-in customer |
| GET / POST / DELETE | `/wishlist`, `/wishlist/:productId` | Signed-in customer |
| GET / POST | `/admin/products` | ADMIN or STAFF |
| PATCH / DELETE | `/admin/products/:id` | ADMIN or STAFF |
| POST | `/operations/reservations/expire` | ADMIN or STAFF |

## Smoke test behavior

`npm run test:smoke` expects the API to be running and seeded. It checks health/catalogue responses and verifies that cart, account-address and admin routes reject unauthenticated requests. It is not a replacement for unit tests, payment sandbox tests or browser end-to-end tests.
