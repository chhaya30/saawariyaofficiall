import assert from 'node:assert/strict';
import test from 'node:test';
import { CartActivityType } from '@prisma/client';
import { CartActivityService } from './cart-activity.service';

test('records checkout and purchase line events idempotently', async () => {
  const calls: Array<{ data: Array<Record<string, unknown>>; skipDuplicates?: boolean }> = [];
  const service = new CartActivityService({} as never);
  const tx = {
    cartActivityEvent: {
      createMany: async (input: { data: Array<Record<string, unknown>>; skipDuplicates?: boolean }) => {
        calls.push(input);
        return { count: input.data.length };
      },
    },
  } as never;

  const lines = [{ lineId: 'line-1', productId: 'product-1', variantId: 'variant-1', quantity: 2 }];
  for (const eventType of [CartActivityType.CHECKOUT_STARTED, CartActivityType.PURCHASE_COMPLETED]) {
    await service.recordOrderEvents(tx, {
      eventType,
      cartId: 'cart-1',
      customerId: 'customer-1',
      orderId: 'order-1',
      lines,
    });
  }

  assert.equal(calls.length, 2);
  assert.equal(calls[0].data[0].eventType, CartActivityType.CHECKOUT_STARTED);
  assert.equal(calls[1].data[0].eventType, CartActivityType.PURCHASE_COMPLETED);
  assert.equal(calls[0].data[0].orderId, 'order-1');
  assert.equal(calls[0].data[0].quantity, 2);
  assert.equal(calls[0].skipDuplicates, true);
});

test('guest activity is attached to an account cart after a guest merge', async () => {
  let inserted: Array<Record<string, unknown>> = [];
  const anonymousCartId = 'c91e6584-44d7-4e31-bf3d-d59dd62902dc';
  const tx = {
    $queryRaw: async () => [],
    product: { findMany: async () => [{ id: 'product-1' }] },
    productVariant: { findMany: async () => [{ id: 'variant-1', productId: 'product-1' }] },
    cartActivityEvent: {
      findMany: async () => [{
        eventKey: `merge:${anonymousCartId}`,
        cartId: 'cart-1',
        customerId: 'customer-1',
      }],
      createMany: async (input: { data: Array<Record<string, unknown>>; skipDuplicates?: boolean }) => {
        inserted = input.data;
        assert.equal(input.skipDuplicates, true);
        return { count: 1 };
      },
    },
  };
  const prisma = { $transaction: async (work: (client: typeof tx) => unknown) => work(tx) };
  const service = new CartActivityService(prisma as never);

  const result = await service.recordGuestEvents([{
    eventKey: '8e3acabe-2405-44fd-8ddd-3da2cbd348de',
    anonymousCartId,
    eventType: 'ADD_TO_CART',
    productId: 'product-1',
    variantId: 'variant-1',
    quantity: 1,
    itemCount: 1,
    occurredAt: new Date().toISOString(),
  }]);

  assert.deepEqual(result, { recorded: 1 });
  assert.equal(inserted[0].cartId, 'cart-1');
  assert.equal(inserted[0].customerId, 'customer-1');
  assert.equal(inserted[0].anonymousCartId, null);
});
