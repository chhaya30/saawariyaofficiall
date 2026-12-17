import assert from 'node:assert/strict';
import test from 'node:test';
import { BadRequestException } from '@nestjs/common';
import { OperationsService } from './operations.service';

const VARIANT_ID = 'variant-1';
const ACTOR_ID = 'staff-1';

function createHarness(updateCount: number, overrides: Record<string, unknown> = {}) {
  const variant = {
    id: VARIANT_ID,
    productId: 'product-1',
    isActive: true,
    sku: 'SKU-1',
    onHand: 10,
    reserved: 3,
    price: null,
    product: { id: 'product-1', name: 'Test product', status: 'ACTIVE', basePrice: { mul: () => 200 } },
    ...overrides,
  };
  const updateCalls: unknown[] = [];
  let inventoryEventCount = 0;
  let storeSaleCount = 0;
  const tx = {
    productVariant: {
      findUnique: async () => variant,
      updateMany: async (args: unknown) => {
        updateCalls.push(args);
        return { count: updateCount };
      },
    },
    inventoryEvent: {
      create: async () => {
        inventoryEventCount += 1;
        return {};
      },
    },
    storeSale: {
      create: async () => {
        storeSaleCount += 1;
        return {};
      },
    },
  };
  const prisma = {
    $transaction: (work: (client: typeof tx) => Promise<unknown>) => work(tx),
  };
  const gateway = { emitInventoryUpdate() {}, emitStoreSale() {} };
  return {
    service: new OperationsService(prisma as never, gateway as never),
    updateCalls,
    get inventoryEventCount() { return inventoryEventCount; },
    get storeSaleCount() { return storeSaleCount; },
  };
}

test('manual inventory adjustment refuses to overwrite a concurrent stock change', async () => {
  const harness = createHarness(0);

  await assert.rejects(
    harness.service.adjustInventory(ACTOR_ID, VARIANT_ID, -1),
    error => error instanceof BadRequestException && error.message.includes('please retry'),
  );
  assert.deepEqual(harness.updateCalls, [{
    where: { id: VARIANT_ID, onHand: 10, reserved: 3 },
    data: { onHand: 9 },
  }]);
  assert.equal(harness.inventoryEventCount, 0);
});

test('store sale refuses to overwrite a concurrent stock change', async () => {
  const harness = createHarness(0);

  await assert.rejects(
    harness.service.createStoreSale(ACTOR_ID, VARIANT_ID, 2),
    error => error instanceof BadRequestException && error.message.includes('please retry'),
  );
  assert.deepEqual(harness.updateCalls, [{
    where: { id: VARIANT_ID, onHand: 10, reserved: 3 },
    data: { onHand: 8 },
  }]);
  assert.equal(harness.inventoryEventCount, 0);
  assert.equal(harness.storeSaleCount, 0);
});

test('manual inventory adjustment cannot reduce stock below reserved quantity', async () => {
  const harness = createHarness(1, { onHand: 5, reserved: 4 });

  await assert.rejects(
    harness.service.adjustInventory(ACTOR_ID, VARIANT_ID, -2),
    error => error instanceof BadRequestException && error.message.includes('below reserved quantity'),
  );
  assert.equal(harness.updateCalls.length, 0);
});

test('today sales query starts at midnight in Asia/Kolkata', async () => {
  let start: Date | undefined;
  const prisma = {
    productVariant: { findMany: async () => [] },
    storeSale: {
      findMany: async () => [],
      aggregate: async ({ where }: { where: { createdAt: { gte: Date } } }) => {
        start = where.createdAt.gte;
        return { _sum: { total: null, quantity: null }, _count: { id: 0 } };
      },
    },
    inventoryEvent: { findMany: async () => [] },
  };
  const service = new OperationsService(prisma as never, {} as never);

  await service.dashboard(new Date('2026-01-02T18:30:00.000Z'));

  assert.equal(start?.toISOString(), '2026-01-02T18:30:00.000Z');
});
