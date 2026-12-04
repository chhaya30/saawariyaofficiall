CREATE TYPE "CartActivityType" AS ENUM (
  'ADD_TO_CART',
  'REMOVE_FROM_CART',
  'CART_QUANTITY_UPDATED',
  'CHECKOUT_STARTED',
  'PURCHASE_COMPLETED',
  'CART_MERGED'
);

CREATE TABLE "CartActivityEvent" (
  "id" UUID NOT NULL,
  "eventKey" VARCHAR(180) NOT NULL,
  "eventType" "CartActivityType" NOT NULL,
  "cartId" UUID,
  "anonymousCartId" UUID,
  "customerId" UUID,
  "productId" UUID,
  "variantId" UUID,
  "orderId" UUID,
  "quantity" INTEGER,
  "previousQuantity" INTEGER,
  "itemCount" INTEGER NOT NULL DEFAULT 0,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CartActivityEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CartActivityEvent_itemCount_check" CHECK ("itemCount" >= 0),
  CONSTRAINT "CartActivityEvent_quantity_check" CHECK ("quantity" IS NULL OR "quantity" >= 0),
  CONSTRAINT "CartActivityEvent_previousQuantity_check" CHECK ("previousQuantity" IS NULL OR "previousQuantity" >= 0),
  CONSTRAINT "CartActivityEvent_order_required_check" CHECK (
    "eventType" NOT IN ('CHECKOUT_STARTED', 'PURCHASE_COMPLETED') OR "orderId" IS NOT NULL
  ),
  CONSTRAINT "CartActivityEvent_merge_identity_check" CHECK (
    "eventType" <> 'CART_MERGED' OR ("cartId" IS NOT NULL AND "anonymousCartId" IS NOT NULL)
  )
);

CREATE UNIQUE INDEX "CartActivityEvent_eventKey_key" ON "CartActivityEvent"("eventKey");
CREATE UNIQUE INDEX "CartActivityEvent_orderId_eventType_productId_variantId_key"
  ON "CartActivityEvent"("orderId", "eventType", "productId", "variantId");
CREATE INDEX "CartActivityEvent_eventType_occurredAt_idx"
  ON "CartActivityEvent"("eventType", "occurredAt");
CREATE INDEX "CartActivityEvent_cartId_occurredAt_idx"
  ON "CartActivityEvent"("cartId", "occurredAt");
CREATE INDEX "CartActivityEvent_anonymousCartId_occurredAt_idx"
  ON "CartActivityEvent"("anonymousCartId", "occurredAt");
CREATE INDEX "CartActivityEvent_productId_eventType_occurredAt_idx"
  ON "CartActivityEvent"("productId", "eventType", "occurredAt");
CREATE INDEX "CartActivityEvent_orderId_eventType_idx"
  ON "CartActivityEvent"("orderId", "eventType");
CREATE INDEX "CartActivityEvent_customerId_occurredAt_idx"
  ON "CartActivityEvent"("customerId", "occurredAt");

ALTER TABLE "CartActivityEvent"
  ADD CONSTRAINT "CartActivityEvent_cartId_fkey"
  FOREIGN KEY ("cartId") REFERENCES "Cart"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CartActivityEvent"
  ADD CONSTRAINT "CartActivityEvent_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CartActivityEvent"
  ADD CONSTRAINT "CartActivityEvent_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CartActivityEvent"
  ADD CONSTRAINT "CartActivityEvent_variantId_fkey"
  FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CartActivityEvent"
  ADD CONSTRAINT "CartActivityEvent_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
