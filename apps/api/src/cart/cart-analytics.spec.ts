import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { PrismaClient, CartActivityType } from '@prisma/client';
import { ForbiddenException } from '@nestjs/common';
import { AdminAnalyticsController } from '../admin/admin.controller';
import { AdminService } from '../admin/admin.service';
import { AuthenticatedRequest } from '../common/guards/jwt-auth.guard';
import { CartAnalyticsService } from './cart-analytics.service';
import { PrismaService } from '../prisma/prisma.service';

const prisma = new PrismaClient();
const config = {
  get: (key: string) => key === 'CART_ABANDONMENT_MINUTES' ? '30' : undefined,
} as ConfigService;

after(async () => {
  await prisma.$disconnect();
});

test('cart analytics endpoint preserves STAFF policy and rejects CUSTOMER access', async () => {
  const analytics = {
    getAnalytics: async (from?: string, to?: string) => ({ from, to }),
  };
  const controller = new AdminAnalyticsController(
    {} as AdminService,
    analytics as CartAnalyticsService,
  );
  const customerRequest = { user: { role: 'CUSTOMER' } } as AuthenticatedRequest;
  assert.throws(
    () => controller.getCartActivity(customerRequest),
    error => error instanceof ForbiddenException,
  );

  const staffRequest = { user: { role: 'STAFF' } } as AuthenticatedRequest;
  assert.deepEqual(await controller.getCartActivity(staffRequest, '2026-01-01', '2026-01-02'), {
    from: '2026-01-01',
    to: '2026-01-02',
  });
});

test('date filters and abandonment ignore cleared, converted, and actively reserved carts', {
  skip: !process.env.DATABASE_URL,
}, async () => {
  await prisma.$connect();
  const now = new Date();
  const rangeFrom = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
  const rangeTo = now.toISOString();
  const oldActivityAt = new Date(now.getTime() - 60 * 60 * 1000);
  const analytics = new CartAnalyticsService(prisma as unknown as PrismaService, config);
  const before = await analytics.getAnalytics(rangeFrom, rangeTo);
  const filteredFrom = new Date(oldActivityAt.getTime() - 2 * 60 * 1000).toISOString();
  const filteredTo = new Date(oldActivityAt.getTime() - 30 * 1000).toISOString();
  const beforeFiltered = await analytics.getAnalytics(filteredFrom, filteredTo);
  const unrelatedFrom = new Date(now.getTime() - 10 * 60 * 1000).toISOString();
  const unrelatedTo = new Date(now.getTime() - 5 * 60 * 1000).toISOString();
  const beforeUnrelated = await analytics.getAnalytics(unrelatedFrom, unrelatedTo);
  const beforeCounts = await prisma.$transaction(async tx => ({
    users: await tx.user.count(),
    products: await tx.product.count(),
    orders: await tx.order.count(),
    carts: await tx.cart.count(),
    activityEvents: await tx.cartActivityEvent.count(),
  }));
  const rollback = new Error('Rollback cart analytics fixtures');

  try {
    await prisma.$transaction(async tx => {
      const fixtureAnalytics = new CartAnalyticsService(tx as unknown as PrismaService, config);
      const user = await tx.user.create({
        data: {
          name: 'Analytics test fixture',
          email: `cart-analytics-${randomUUID()}@example.invalid`,
          passwordHash: 'not-a-real-password-hash',
        },
      });
      const product = await tx.product.create({
        data: {
          name: 'Analytics fixture product',
          slug: `cart-analytics-${randomUUID()}`,
          description: 'Temporary test fixture',
          basePrice: 1,
          status: 'ACTIVE',
        },
      });
      const variant = await tx.productVariant.create({
        data: { productId: product.id, sku: `CART-${randomUUID()}`, onHand: 10 },
      });
      const cart = await tx.cart.create({ data: { userId: user.id } });
      await tx.cartItem.create({
        data: { cartId: cart.id, productId: product.id, variantId: variant.id, quantity: 1 },
      });
      const completedOrder = await tx.order.create({
        data: {
          orderNumber: `TEST-${randomUUID()}`,
          userId: user.id,
          status: 'CONFIRMED',
          subtotal: 1,
          grandTotal: 1,
          shippingAddress: {},
        },
      });
      await tx.order.create({
        data: {
          orderNumber: `TEST-${randomUUID()}`,
          userId: user.id,
          status: 'PAYMENT_PENDING',
          subtotal: 1,
          grandTotal: 1,
          shippingAddress: {},
          reservationExpiresAt: new Date(now.getTime() + 5 * 60 * 1000),
        },
      });

      const abandonedId = randomUUID();
      await tx.cartActivityEvent.create({
        data: {
          eventKey: randomUUID(),
          eventType: CartActivityType.ADD_TO_CART,
          anonymousCartId: abandonedId,
          productId: product.id,
          variantId: variant.id,
          quantity: 3,
          itemCount: 3,
          occurredAt: new Date(oldActivityAt.getTime() - 60 * 1000),
        },
      });
      await tx.cartActivityEvent.create({
        data: {
          eventKey: randomUUID(),
          eventType: CartActivityType.REMOVE_FROM_CART,
          anonymousCartId: abandonedId,
          productId: product.id,
          variantId: variant.id,
          quantity: 1,
          itemCount: 2,
          occurredAt: oldActivityAt,
        },
      });

      const clearedId = randomUUID();
      await tx.cartActivityEvent.create({
        data: {
          eventKey: randomUUID(),
          eventType: CartActivityType.ADD_TO_CART,
          anonymousCartId: clearedId,
          productId: product.id,
          variantId: variant.id,
          quantity: 1,
          itemCount: 1,
          occurredAt: new Date(now.getTime() - 55 * 60 * 1000),
        },
      });
      await tx.cartActivityEvent.create({
        data: {
          eventKey: randomUUID(),
          eventType: CartActivityType.REMOVE_FROM_CART,
          anonymousCartId: clearedId,
          productId: product.id,
          variantId: variant.id,
          quantity: 1,
          itemCount: 0,
          occurredAt: new Date(now.getTime() - 54 * 60 * 1000),
        },
      });

      const convertedId = randomUUID();
      await tx.cartActivityEvent.create({
        data: {
          eventKey: randomUUID(),
          eventType: CartActivityType.CHECKOUT_STARTED,
          anonymousCartId: convertedId,
          customerId: user.id,
          orderId: completedOrder.id,
          itemCount: 1,
          occurredAt: new Date(now.getTime() - 52 * 60 * 1000),
        },
      });
      await tx.cartActivityEvent.create({
        data: {
          eventKey: randomUUID(),
          eventType: CartActivityType.PURCHASE_COMPLETED,
          anonymousCartId: convertedId,
          customerId: user.id,
          orderId: completedOrder.id,
          itemCount: 1,
          occurredAt: new Date(now.getTime() - 51 * 60 * 1000),
        },
      });

      await tx.cartActivityEvent.create({
        data: {
          eventKey: randomUUID(),
          eventType: CartActivityType.ADD_TO_CART,
          cartId: cart.id,
          customerId: user.id,
          productId: product.id,
          variantId: variant.id,
          quantity: 1,
          itemCount: 1,
          occurredAt: new Date(now.getTime() - 40 * 60 * 1000),
        },
      });

      const result = await fixtureAnalytics.getAnalytics(rangeFrom, rangeTo);
      assert.equal(
        result.summary.abandonedCarts,
        before.summary.abandonedCarts + 1,
        JSON.stringify({ before: before.summary, after: result.summary }),
      );
      assert.equal(result.summary.totalCartAdditions, before.summary.totalCartAdditions + 3);
      assert.equal(result.summary.totalCartRemovals, before.summary.totalCartRemovals + 2);
      assert.equal(result.summary.totalCheckoutInitiations, before.summary.totalCheckoutInitiations + 1);
      assert.equal(result.summary.completedPurchases, before.summary.completedPurchases + 1);
      const beforeConverted = Math.round(
        before.summary.cartToPurchaseConversionRate * before.summary.totalCheckoutInitiations / 100,
      );
      const expectedConversion = Number(
        (((beforeConverted + 1) / (before.summary.totalCheckoutInitiations + 1)) * 100).toFixed(2),
      );
      assert.equal(
        result.summary.cartToPurchaseConversionRate,
        expectedConversion,
      );

      const filtered = await fixtureAnalytics.getAnalytics(filteredFrom, filteredTo);
      assert.equal(
        filtered.summary.totalCartAdditions,
        beforeFiltered.summary.totalCartAdditions + 1,
      );
      const unrelated = await fixtureAnalytics.getAnalytics(unrelatedFrom, unrelatedTo);
      assert.equal(
        unrelated.summary.totalCartAdditions,
        beforeUnrelated.summary.totalCartAdditions,
      );
      assert.equal(result.productActivity.some(row => row.productId === product.id), true);

      throw rollback;
    }, { timeout: 60_000 });
  } catch (error) {
    if (error !== rollback) throw error;
  }

  const afterCounts = await prisma.$transaction(async tx => ({
    users: await tx.user.count(),
    products: await tx.product.count(),
    orders: await tx.order.count(),
    carts: await tx.cart.count(),
    activityEvents: await tx.cartActivityEvent.count(),
  }));
  assert.deepEqual(afterCounts, beforeCounts);
});
