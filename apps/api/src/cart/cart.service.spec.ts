import assert from 'node:assert/strict';
import test from 'node:test';
import { NotFoundException } from '@nestjs/common';
import { CartActivityType } from '@prisma/client';
import { CartService } from './cart.service';

function createHarness(options: {
  existingItem?: Record<string, unknown> | null;
  remainingQuantity?: number;
} = {}) {
  const events: Array<Record<string, unknown>> = [];
  const item = options.existingItem === undefined ? {
    id: 'item-1',
    cartId: 'cart-1',
    productId: 'product-1',
    variantId: 'variant-1',
    quantity: 2,
    variant: { onHand: 10, reserved: 0 },
  } : options.existingItem;
  const tx = {
    productVariant: {
      findFirst: async () => ({ onHand: 10, reserved: 0 }),
    },
    cart: {
      upsert: async () => ({ id: 'cart-1', userId: 'customer-1' }),
    },
    cartItem: {
      findFirst: async () => item,
      create: async () => undefined,
      update: async () => undefined,
      delete: async () => undefined,
      aggregate: async () => ({ _sum: { quantity: options.remainingQuantity ?? 3 } }),
    },
  };
  const prisma = {
    $transaction: async (work: (client: typeof tx) => unknown) => work(tx),
    cart: { findUnique: async () => ({ id: 'cart-1', items: [] }) },
  };
  const activity = {
    record: async (_client: unknown, event: Record<string, unknown>) => { events.push(event); },
  };
  return {
    service: new CartService(prisma as never, activity as never),
    events,
  };
}

test('records an add-to-cart event in the same transaction as the cart mutation', async () => {
  const { service, events } = createHarness({ existingItem: null, remainingQuantity: 3 });
  await service.add('customer-1', 'product-1', 'variant-1', 2);

  assert.equal(events.length, 1);
  assert.equal(events[0].eventType, CartActivityType.ADD_TO_CART);
  assert.equal(events[0].quantity, 2);
  assert.equal(events[0].itemCount, 3);
});

test('records the previous and new quantities for cart quantity updates', async () => {
  const { service, events } = createHarness({ remainingQuantity: 4 });
  await service.update('customer-1', 'item-1', 4);

  assert.equal(events[0].eventType, CartActivityType.CART_QUANTITY_UPDATED);
  assert.equal(events[0].previousQuantity, 2);
  assert.equal(events[0].quantity, 4);
  assert.equal(events[0].itemCount, 4);
});

test('does not record a quantity update when the value is unchanged', async () => {
  const { service, events } = createHarness();
  await service.update('customer-1', 'item-1', 2);

  assert.equal(events.length, 0);
});

test('records explicit removal with the remaining cart count', async () => {
  const { service, events } = createHarness({ remainingQuantity: 1 });
  await service.remove('customer-1', 'item-1');

  assert.equal(events[0].eventType, CartActivityType.REMOVE_FROM_CART);
  assert.equal(events[0].quantity, 2);
  assert.equal(events[0].itemCount, 1);
});

test('rejects address updates unless the address belongs to the authenticated customer', async () => {
  let where: Record<string, string> | undefined;
  const tx = {
    address: {
      findFirst: async (args: { where: Record<string, string> }) => {
        where = args.where;
        return null;
      },
      updateMany: async () => undefined,
      update: async () => undefined,
    },
  };
  const service = new CartService({ $transaction: async (work: (client: typeof tx) => unknown) => work(tx) } as never, {} as never);

  await assert.rejects(
    service.updateAddress('customer-1', 'address-2', { line1: 'Updated address' }),
    NotFoundException,
  );
  assert.deepEqual(where, { id: 'address-2', userId: 'customer-1' });
});

test('setting an address as default clears defaults only for that customer', async () => {
  const calls: Array<{ where: Record<string, string>; data: Record<string, unknown> }> = [];
  const tx = {
    address: {
      findFirst: async () => ({ id: 'address-1' }),
      updateMany: async (args: { where: Record<string, string>; data: Record<string, unknown> }) => { calls.push(args); },
      update: async (args: { where: Record<string, string>; data: Record<string, unknown> }) => args,
    },
  };
  const service = new CartService({ $transaction: async (work: (client: typeof tx) => unknown) => work(tx) } as never, {} as never);

  await service.updateAddress('customer-1', 'address-1', { isDefault: true });

  assert.deepEqual(calls, [{ where: { userId: 'customer-1' }, data: { isDefault: false } }]);
});

test('profile updates return only supported account fields and normalize an empty phone number', async () => {
  let updateArgs: Record<string, unknown> | undefined;
  const safeProfile = { id: 'customer-1', name: 'Updated Name', email: 'customer@example.com', phone: null, role: 'CUSTOMER', createdAt: new Date() };
  const service = new CartService({
    user: {
      update: async (args: Record<string, unknown>) => {
        updateArgs = args;
        return safeProfile;
      },
    },
  } as never, {} as never);

  const result = await service.updateProfile('customer-1', { name: ' Updated Name ', phone: '   ' });

  assert.deepEqual((updateArgs?.data), { name: 'Updated Name', phone: null });
  assert.equal('passwordHash' in (updateArgs?.select as Record<string, unknown>), false);
  assert.deepEqual(result, safeProfile);
});
