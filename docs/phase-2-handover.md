# Phase 2 handover — backend and catalogue integration

## Included
- NestJS API under `apps/api`, globally prefixed with `/api/v1`.
- Prisma/PostgreSQL schema and seed data for categories, products, variants and commerce entities.
- Registration/login endpoints with bcrypt password hashing and JWT issuance.
- Catalogue endpoints: `GET /health`, `GET /categories`, `GET /products`, `GET /products/:slug`.
- Storefront catalogue hook reads `NEXT_PUBLIC_API_URL`; when the API is unavailable it retains the local design catalogue so Phase 1 can still be previewed.
- Home, collections, search and product detail surfaces can consume API-backed catalogue data. Product detail routes use the product slug when available.

## Local setup
1. Copy `apps/api/.env.example` to `apps/api/.env`.
2. Copy `apps/storefront/.env.example` to `apps/storefront/.env.local`.
3. Start services: `docker compose -f infra/docker/docker-compose.yml up -d`.
4. Install dependencies at the repo root: `npm install`.
5. Generate Prisma client: `npm run db:generate`.
6. Run migration from the root: `npm run db:migrate -- --name init`.
7. Seed the catalogue: `npm run db:seed`.
8. In terminal 1 run `npm run dev:api`; in terminal 2 run `npm run dev:storefront`.

## Smoke checks
- `GET http://localhost:4000/api/v1/health` should return status `ok`.
- `GET http://localhost:4000/api/v1/categories` should return seeded categories.
- `GET http://localhost:4000/api/v1/products?limit=100` should return seeded products.
- Open `http://localhost:3000`; catalogue content should switch to API data when both API and database are available. If not, the demo catalogue remains visible.

## Still not production-ready
Cart/wishlist are currently client-side state, checkout is not wired to orders, and there is no role-guarded admin API yet. Add JWT validation/guards, authorization, rate limiting, persistent cart endpoints, account endpoints, admin CRUD, automated tests and security review before production. Payment and inventory reservation belong to Phase 3.
