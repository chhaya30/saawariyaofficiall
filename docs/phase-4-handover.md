# Saawariya Phase 4 — Store Operations and Inventory

## Added
- Staff-only operations dashboard and inventory APIs.
- Safe manual inventory adjustment with a transaction and audit event.
- Store counter-sale endpoint that atomically decrements stock and records a receipt plus inventory event.
- Low-stock and available-stock summaries.
- Authenticated Socket.IO namespace `/operations` for staff; send `{ token: "<JWT>" }` in socket handshake auth. Events: `inventory.updated`, `store-sale.created`.

## Schema update
`StoreSale` was added to Prisma. Run `npm run db:generate`, then `npm run db:migrate -- --name phase4_store_sales` from the API workspace / root script convention. Review generated migration before applying to shared or production databases.

## Endpoints (JWT required; ADMIN or STAFF role)
- `GET /api/v1/operations/dashboard`
- `GET /api/v1/operations/inventory`
- `POST /api/v1/operations/inventory/adjust` body: `{ "variantId": "<uuid>", "delta": 5, "note": "Stock received" }`
- `POST /api/v1/operations/store-sales` body: `{ "variantId": "<uuid>", "quantity": 1, "note": "Counter sale" }`

## Important behavior
- Available stock is `onHand - reserved`.
- Manual adjustments cannot reduce on-hand stock below reserved quantity.
- Counter sales fail if stock is insufficient; stock decrement is conditional and transactional.
- The dashboard's low-stock count currently uses `onHand <= 5`; the inventory list computes low stock from available stock. Align this threshold/definition before production.
- Socket CORS currently permits origins at the Socket.IO layer; deploy behind an explicit origin allowlist and HTTPS. The JWT is verified at connection time; consider periodic revalidation for long-lived sessions.

## Verification status
Code and package metadata were authored, but dependencies were not installed and no live database / websocket test was run in this environment. Test role restrictions, concurrent counter sales, stock adjustments and reconnect behavior locally before relying on this operationally.
