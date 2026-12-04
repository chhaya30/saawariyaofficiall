# Saawariya API — Phase 2 foundation

NestJS REST API scaffold with PostgreSQL via Prisma. It currently provides a health endpoint, customer registration/login with bcrypt password hashing and JWT issuance, and public category/product catalogue endpoints.

## Setup

```bash
cp .env.example .env
# Set DATABASE_URL to a PostgreSQL database and replace JWT_SECRET with a long random secret.
npm install
npm run db:generate
npm run db:migrate -- --name init
npm run db:seed
npm run dev
```

API base URL: `http://localhost:4000/api/v1`

- `GET /health`
- `GET /categories`
- `GET /products?category=sarees&q=rose&limit=24`
- `GET /products/:slug`
- `POST /auth/register` with `{ "name", "email", "password", "phone?" }`
- `POST /auth/login` with `{ "email", "password" }`

## Development product image storage

Product image storage defaults to Cloudflare R2. To use the local filesystem for development, set `IMAGE_STORAGE_DRIVER=local` and `LOCAL_UPLOADS_PUBLIC_BASE_URL=http://localhost:4000/api/v1/uploads` in the API `.env`. Change the URL's host and port if the API is served elsewhere. Local storage is rejected unless `NODE_ENV=development`; production never falls back to local files.

Uploads are stored under `apps/api/uploads/<product-id>/` with generated UUID filenames. The directory is created on first upload and excluded from source control. The API serves only validated product-image paths at `/api/v1/uploads/<product-id>/<filename>`. Existing upload authentication, image validation, 5 MB limit, and 20-image-per-product limit still apply. Local files are development-only and are not a durable production storage solution.

## Current boundaries

- Authentication issues JWTs, but protected-route guards/role policies and refresh-token rotation still need to be added before production.
- Register/login endpoints need rate limiting and account recovery before public deployment.
- Payment, shipping, inventory reservation, order creation, cart endpoints, admin authorization and audit workflows are later Phase 2/3 work; their core data models are included in the Prisma schema where appropriate.
- Never commit `.env`. Use a unique production JWT secret and managed database credentials.
