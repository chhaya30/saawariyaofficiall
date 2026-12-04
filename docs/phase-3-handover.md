# Phase 3 — Checkout, Orders & Payments

## Included

- Authenticated `POST /api/v1/checkout` accepts variant IDs, quantities, a shipping address, and `RAZORPAY` or `COD`.
- Prices are read from PostgreSQL, not from client-supplied amounts. Shipping is currently a simple development rule: ₹99 below ₹5,000 and free at/above ₹5,000. Tax is deliberately zero until a reviewed tax policy is configured.
- Stock is reserved inside a serializable transaction using a conditional SQL update (`onHand - reserved >= requested quantity`) to reduce overselling under concurrency.
- COD checkout confirms the order and decrements both on-hand and reserved inventory in a transaction.
- Razorpay order creation uses server-side credentials and paise amounts. Configure a webhook in Razorpay Dashboard pointing to `POST /api/v1/payments/razorpay/webhook` and use the exact same secret in `RAZORPAY_WEBHOOK_SECRET`.
- Webhook signatures are verified against the raw request body using HMAC SHA-256 and timing-safe comparison. Captured payments are amount-checked before confirming the order. Duplicate successful/failed events are guarded by payment status.
- Authenticated `GET /api/v1/orders` and `GET /api/v1/orders/:id` only return orders owned by the current user.

## Environment

Set these in `apps/api/.env` (never commit real values):

```dotenv
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
```

Online checkout returns `503` when test/live Razorpay keys are not configured. COD remains available.

## Request example

```json
{
  "paymentMethod": "COD",
  "idempotencyKey": "checkout-session-unique-key",
  "shippingAddress": {
    "fullName": "Demo Customer",
    "phone": "9999999999",
    "line1": "12 Example Road",
    "city": "Mumbai",
    "state": "Maharashtra",
    "postalCode": "400001",
    "country": "India"
  },
  "items": [{ "variantId": "REPLACE_WITH_REAL_VARIANT_UUID", "quantity": 1 }]
}
```

Send `Authorization: Bearer <accessToken>` and `Content-Type: application/json`.

## Important limitations before production

- Run Prisma migration and seed against a disposable local PostgreSQL database, then run API tests before use. A live compile/database run has not been verified in this environment.
- Implement reservation expiration/reconciliation. Currently a pending Razorpay order can hold stock until a payment success/failure webhook arrives or Razorpay initialization fails.
- A late captured payment after a prior `payment.failed` event needs a formal reconciliation/refund workflow; do not rely on browser callbacks for payment truth.
- Configure tax, shipping, coupon, cancellation, refund, invoice, payment retry, and customer support policies before launch.
- Add persistent webhook-event deduplication by provider event ID, rate limiting, structured audit logs, and integration tests. Payment status checks provide a basic duplicate guard but are not a substitute for a durable webhook inbox.
- The Razorpay webhook route must be reachable from Razorpay. For local development use a secure tunnel and test-mode credentials only.
