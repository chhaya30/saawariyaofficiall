import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { BadGatewayException, BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { CartActivityType } from '@prisma/client';
import test from 'node:test';
import { CheckoutService } from './checkout.service';
import { CreateCheckoutDto } from './dto/create-checkout.dto';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const PRODUCT_ID = '00000000-0000-4000-8000-000000000002';
const VARIANT_ID = '00000000-0000-4000-8000-000000000003';
const ORDER_ID = '00000000-0000-4000-8000-000000000004';
const PAYMENT_ID = '00000000-0000-4000-8000-000000000005';
const TEST_KEY_SECRET = 'mock-razorpay-test-key-secret';
const TEST_WEBHOOK_SECRET = 'mock-razorpay-test-webhook-secret';

test('order detail lookup is scoped to the authenticated customer', async () => {
  let where: Record<string, string> | undefined;
  const service = new CheckoutService({
    order: {
      findFirst: async (args: { where: Record<string, string> }) => {
        where = args.where;
        return null;
      },
    },
  } as never, { get: () => undefined } as never, {} as never);

  await assert.rejects(service.getOrder(USER_ID, ORDER_ID), NotFoundException);
  assert.deepEqual(where, { id: ORDER_ID, userId: USER_ID });
});

test('order history lookup is scoped to the authenticated customer', async () => {
  let where: Record<string, string> | undefined;
  const service = new CheckoutService({
    order: {
      findMany: async (args: { where: Record<string, string> }) => {
        where = args.where;
        return [];
      },
    },
  } as never, { get: () => undefined } as never, {} as never);

  await service.listOrders(USER_ID);
  assert.deepEqual(where, { userId: USER_ID });
});

type MockOptions = {
  existingPayment?: boolean;
  provider?: 'COD' | 'RAZORPAY';
  orderStatus?: string;
  reservationExpired?: boolean;
  withoutWebhookSecret?: boolean;
  openCodOrderCount?: number;
  codMaxOrderInr?: string;
  codMaxOpenOrders?: string;
};

function checkoutRequest(overrides: Partial<CreateCheckoutDto> = {}): CreateCheckoutDto {
  return {
    items: [{ variantId: VARIANT_ID, quantity: 1 }],
    shippingAddress: {
      fullName: 'Test Customer',
      phone: '0000000000',
      line1: 'Test address',
      city: 'Test city',
      state: 'Test state',
      postalCode: '00000',
      country: 'India',
    },
    paymentMethod: 'COD',
    idempotencyKey: randomUUID(),
    ...overrides,
  };
}

function createHarness(options: MockOptions = {}) {
  const now = new Date();
  const address = checkoutRequest().shippingAddress;
  const item = {
    id: 'order-item-1',
    orderId: ORDER_ID,
    productId: PRODUCT_ID,
    variantId: VARIANT_ID,
    productName: 'Test product',
    sku: 'TEST-1',
    quantity: 1,
    unitPrice: 100,
    lineTotal: 100,
  };
  const state: {
    order: Record<string, any> | null;
    payment: Record<string, any> | null;
    stock: { onHand: number; reserved: number };
    inventoryEvents: Array<Record<string, unknown>>;
    activityEvents: Array<Record<string, any>>;
    webhookEvents: Map<string, Record<string, any>>;
    orderCreates: number;
    paymentCreates: number;
    providerOrderCreates: number;
    providerFetches: number;
    openCodOrderCount: number;
    openCodOrderFilter: Record<string, unknown> | null;
  } = {
    order: options.existingPayment ? {
      id: ORDER_ID,
      orderNumber: 'SAW-TEST-1',
      userId: USER_ID,
      status: options.orderStatus ?? 'PAYMENT_PENDING',
      subtotal: 100,
      shippingTotal: 9,
      taxTotal: 0,
      grandTotal: 109,
      currency: 'INR',
      shippingAddress: address,
      items: [{ ...item }],
      payments: [],
      createdAt: now,
      updatedAt: now,
      reservationExpiresAt: options.reservationExpired ? new Date(now.getTime() - 1000) : new Date(now.getTime() + 15 * 60 * 1000),
    } : null,
    payment: options.existingPayment ? {
      id: PAYMENT_ID,
      orderId: ORDER_ID,
      provider: options.provider ?? 'RAZORPAY',
      providerOrderId: 'rp_order_test',
      providerPaymentId: null,
      status: 'CREATED',
      amount: 109,
      currency: 'INR',
      idempotencyKey: '00000000-0000-4000-8000-000000000006',
      rawEvent: null,
    } : null,
    stock: { onHand: 10, reserved: options.existingPayment ? 1 : 0 },
    inventoryEvents: [],
    activityEvents: [],
    webhookEvents: new Map(),
    orderCreates: 0,
    paymentCreates: 0,
    providerOrderCreates: 0,
    providerFetches: 0,
    openCodOrderCount: options.openCodOrderCount ?? 0,
    openCodOrderFilter: null,
  };

  const paymentWithOrder = () => state.payment && state.order
    ? { ...state.payment, order: { ...state.order, items: state.order.items.map((entry: Record<string, unknown>) => ({ ...entry })) } }
    : null;
  const applyVariantUpdate = (where: Record<string, any>, data: Record<string, any>) => {
    if (where.onHand?.gte !== undefined && state.stock.onHand < where.onHand.gte) return { count: 0 };
    if (where.reserved?.gte !== undefined && state.stock.reserved < where.reserved.gte) return { count: 0 };
    if (data.onHand?.decrement) state.stock.onHand -= data.onHand.decrement;
    if (data.onHand?.increment) state.stock.onHand += data.onHand.increment;
    if (data.reserved?.decrement) state.stock.reserved -= data.reserved.decrement;
    if (data.reserved?.increment) state.stock.reserved += data.reserved.increment;
    return { count: 1 };
  };
  const tx = {
    $executeRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings.join('');
      const quantity = Number(values[0]);
      if (sql.includes('"reserved" = "reserved" +')) {
        if (state.stock.onHand - state.stock.reserved < quantity) return 0;
        state.stock.reserved += quantity;
        return 1;
      }
      if (sql.includes('"onHand" = "onHand" -')) {
        if (state.stock.onHand < quantity || state.stock.reserved < quantity) return 0;
        state.stock.onHand -= quantity;
        state.stock.reserved -= quantity;
        return 1;
      }
      return 1;
    },
    productVariant: {
      findMany: async () => [{
        id: VARIANT_ID,
        productId: PRODUCT_ID,
        price: 100,
        isActive: true,
        onHand: state.stock.onHand,
        reserved: state.stock.reserved,
        product: { id: PRODUCT_ID, name: 'Test product', basePrice: 100, status: 'ACTIVE' },
      }],
      updateMany: async ({ where, data }: { where: Record<string, any>; data: Record<string, any> }) => applyVariantUpdate(where, data),
      update: async ({ data }: { data: Record<string, any> }) => {
        applyVariantUpdate({}, data);
        return { id: VARIANT_ID, ...state.stock };
      },
    },
    order: {
      create: async ({ data }: { data: Record<string, any> }) => {
        state.orderCreates++;
        state.order = {
          ...data,
          id: ORDER_ID,
          orderNumber: data.orderNumber,
          userId: data.userId,
          items: data.items.create.map((entry: Record<string, unknown>, index: number) => ({
            ...entry,
            id: `order-item-${index + 1}`,
            orderId: ORDER_ID,
          })),
          payments: [],
          createdAt: now,
          updatedAt: now,
        };
        return { ...state.order, items: state.order.items };
      },
      findFirst: async () => state.order ? {
        ...state.order,
        items: state.order.items.map((entry: Record<string, unknown>) => ({ ...entry })),
        payments: state.payment ? [{ ...state.payment }] : [],
      } : null,
      findUnique: async () => state.order ? {
        ...state.order,
        items: state.order.items.map((entry: Record<string, unknown>) => ({ ...entry })),
      } : null,
      findMany: async () => state.order ? [{ id: state.order.id }] : [],
      count: async ({ where }: { where: Record<string, unknown> }) => {
        state.openCodOrderFilter = where;
        return state.openCodOrderCount;
      },
      updateMany: async ({ where, data }: { where: Record<string, any>; data: Record<string, any> }) => {
        if (!state.order || state.order.id !== where.id ||
          (where.status && state.order.status !== where.status)) return { count: 0 };
        Object.assign(state.order, data, { updatedAt: new Date() });
        return { count: 1 };
      },
      update: async ({ data }: { data: Record<string, any> }) => {
        if (!state.order) throw new Error('Mock order missing');
        Object.assign(state.order, data, { updatedAt: new Date() });
        return { ...state.order, items: state.order.items };
      },
    },
    payment: {
      findUnique: async ({ where }: { where: Record<string, string> }) => {
        if (!state.payment) return null;
        if (where.idempotencyKey && state.payment.idempotencyKey !== where.idempotencyKey) return null;
        if (where.id && state.payment.id !== where.id) return null;
        return paymentWithOrder();
      },
      findFirst: async ({ where }: { where: Record<string, string> }) => {
        if (!state.payment || state.payment.provider !== where.provider ||
          state.payment.providerOrderId !== where.providerOrderId) return null;
        return paymentWithOrder();
      },
      create: async ({ data }: { data: Record<string, any> }) => {
        if (state.payment) throw Object.assign(new Error('Unique idempotency key'), { code: 'P2002' });
        state.paymentCreates++;
        state.payment = { ...data, id: PAYMENT_ID, providerOrderId: null, providerPaymentId: null, rawEvent: null };
        return { ...state.payment };
      },
      update: async ({ data }: { data: Record<string, any> }) => {
        if (!state.payment) throw new Error('Mock payment missing');
        Object.assign(state.payment, data, { updatedAt: new Date() });
        return { ...state.payment };
      },
      updateMany: async ({ where, data }: { where: Record<string, any>; data: Record<string, any> }) => {
        if (!state.payment || state.payment.orderId !== where.orderId) return { count: 0 };
        const statuses = where.status?.in as string[] | undefined;
        if (statuses && !statuses.includes(state.payment.status)) return { count: 0 };
        Object.assign(state.payment, data, { updatedAt: new Date() });
        return { count: 1 };
      },
    },
    inventoryEvent: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        state.inventoryEvents.push(data);
        return data;
      },
    },
    webhookEvent: {
      create: async ({ data }: { data: Record<string, any> }) => {
        if (state.webhookEvents.has(data.providerEventId)) {
          throw Object.assign(new Error('Unique provider event'), { code: 'P2002' });
        }
        const event = { ...data, processedAt: null, processingError: null };
        state.webhookEvents.set(data.providerEventId, event);
        return event;
      },
      findUnique: async ({ where }: { where: { providerEventId: string } }) =>
        state.webhookEvents.get(where.providerEventId) ?? null,
      update: async ({ where, data }: { where: { providerEventId: string }; data: Record<string, any> }) => {
        const event = state.webhookEvents.get(where.providerEventId);
        if (!event) throw new Error('Mock webhook event missing');
        Object.assign(event, data);
        return event;
      },
    },
    cart: { findUnique: async () => null },
  };

  const prisma: Record<string, any> = {
    productVariant: tx.productVariant,
    order: tx.order,
    payment: tx.payment,
    webhookEvent: tx.webhookEvent,
    $transaction: async (work: (client: typeof tx) => unknown) => work(tx),
  };
  const activity = {
    recordOrderEvents: async (_client: unknown, event: Record<string, any>) => {
      state.activityEvents.push(event);
      return { count: event.lines.length };
    },
  };
  const configValues: Record<string, string | undefined> = {
    RAZORPAY_KEY_ID: 'rzp_test_mock',
    RAZORPAY_KEY_SECRET: TEST_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET: options.withoutWebhookSecret ? undefined : TEST_WEBHOOK_SECRET,
    COD_MAX_ORDER_INR: options.codMaxOrderInr,
    COD_MAX_OPEN_ORDERS: options.codMaxOpenOrders,
  };
  const config = {
    get: (key: string) => configValues[key],
  };
  const service = new CheckoutService(prisma as never, config as never, activity as never);
  const provider: {
    orders: { create: () => Promise<{ id: string }> };
    payments: { fetch: (paymentId: string) => Promise<Record<string, unknown>> };
  } = {
    orders: {
      create: async () => {
        state.providerOrderCreates++;
        return { id: 'rp_order_test' };
      },
    },
    payments: {
      fetch: async (paymentId: string) => {
        state.providerFetches++;
        if (providerFetchError) throw providerFetchError;
        return { ...providerPayment, id: providerPayment.id ?? paymentId };
      },
    },
  };
  let providerPayment: Record<string, any> = {
    id: 'rp_payment_test',
    order_id: 'rp_order_test',
    status: 'captured',
    amount: 10900,
    currency: 'INR',
    captured: true,
  };
  let providerFetchError: Error | undefined;
  Reflect.set(service, 'razorpay', provider);

  return {
    service,
    prisma,
    state,
    tx,
    setProviderPayment(value: Record<string, any>) { providerPayment = value; },
    setProviderFetchError(error?: Error) { providerFetchError = error; },
    signCheckout(orderId: string, paymentId: string) {
      return createHmac('sha256', TEST_KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
    },
    signWebhook(rawBody: Buffer) {
      return createHmac('sha256', TEST_WEBHOOK_SECRET).update(rawBody).digest('hex');
    },
  };
}

function verificationRequest(harness: ReturnType<typeof createHarness>, overrides: Record<string, string> = {}) {
  const orderId = 'rp_order_test';
  const paymentId = 'rp_payment_test';
  return {
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: harness.signCheckout(orderId, paymentId),
    ...overrides,
  };
}

test('requires a valid UUID v4 idempotency key before creating a checkout', async () => {
  const harness = createHarness();
  const missing = checkoutRequest({ idempotencyKey: undefined as unknown as string });
  const invalid = checkoutRequest({ idempotencyKey: 'not-a-uuid' });

  await assert.rejects(harness.service.createOrder(USER_ID, missing), error =>
    error instanceof BadRequestException && error.message === 'idempotencyKey is required and must be a UUID v4');
  await assert.rejects(harness.service.createOrder(USER_ID, invalid), error =>
    error instanceof BadRequestException && error.message === 'idempotencyKey is required and must be a UUID v4');
  assert.equal(harness.state.orderCreates, 0);
});

test('reuses an identical COD checkout and confirms stock and purchase analytics only once', async () => {
  const harness = createHarness();
  const request = checkoutRequest();

  const first = await harness.service.createOrder(USER_ID, request);
  harness.state.openCodOrderCount = 3;
  const second = await harness.service.createOrder(USER_ID, request);

  assert.equal(first.order.status, 'CONFIRMED');
  assert.equal('reused' in second && second.reused, true);
  assert.equal(harness.state.orderCreates, 1);
  assert.equal(harness.state.paymentCreates, 1);
  assert.deepEqual(harness.state.stock, { onHand: 9, reserved: 0 });
  assert.equal(harness.state.inventoryEvents.length, 1);
  assert.deepEqual(harness.state.activityEvents.map(event => event.eventType), [
    CartActivityType.CHECKOUT_STARTED,
    CartActivityType.PURCHASE_COMPLETED,
  ]);
});

test('rejects COD orders above the configured value before reserving stock', async () => {
  const harness = createHarness({ codMaxOrderInr: '100' });

  await assert.rejects(
    harness.service.createOrder(USER_ID, checkoutRequest()),
    error => error instanceof BadRequestException && error.message.includes('Choose online payment or adjust your bag'),
  );
  assert.deepEqual(harness.state.stock, { onHand: 10, reserved: 0 });
  assert.equal(harness.state.orderCreates, 0);
});

test('rejects COD orders when the customer has reached the open-order limit', async () => {
  const harness = createHarness({ openCodOrderCount: 3 });

  await assert.rejects(
    harness.service.createOrder(USER_ID, checkoutRequest()),
    error => error instanceof BadRequestException && error.message.includes('Complete or cancel an order'),
  );
  assert.deepEqual(harness.state.stock, { onHand: 10, reserved: 0 });
  assert.equal(harness.state.orderCreates, 0);
  assert.deepEqual(harness.state.openCodOrderFilter, {
    userId: USER_ID,
    status: { in: ['CONFIRMED', 'PROCESSING', 'SHIPPED'] },
    payments: { some: { provider: 'COD' } },
  });
});

test('rejects orders with more than 20 lines before reserving stock', async () => {
  const harness = createHarness();
  const request = checkoutRequest({
    items: Array.from({ length: 21 }, (_, index) => ({ variantId: `variant-${index}`, quantity: 1 })),
  });

  await assert.rejects(
    harness.service.createOrder(USER_ID, request),
    error => error instanceof BadRequestException && error.message.includes('up to 20 different items'),
  );
  assert.deepEqual(harness.state.stock, { onHand: 10, reserved: 0 });
  assert.equal(harness.state.orderCreates, 0);
});

test('rejects reuse of an idempotency key for a different checkout payload', async () => {
  const harness = createHarness();
  const request = checkoutRequest();
  await harness.service.createOrder(USER_ID, request);

  await assert.rejects(
    harness.service.createOrder(USER_ID, checkoutRequest({
      ...request,
      shippingAddress: { ...request.shippingAddress, city: 'Different city' },
    })),
    ConflictException,
  );
  assert.equal(harness.state.orderCreates, 1);
});

test('recovers a concurrent checkout insert conflict by reusing the existing order', async () => {
  const harness = createHarness({ existingPayment: true, provider: 'COD', orderStatus: 'CONFIRMED' });
  harness.state.payment!.idempotencyKey = '00000000-0000-4000-8000-000000000006';
  const originalFindUnique = harness.prisma.payment.findUnique;
  let lookups = 0;
  harness.prisma.payment.findUnique = async (args: { where: Record<string, string> }) => {
    if (args.where.idempotencyKey && ++lookups === 1) return null;
    return originalFindUnique(args);
  };
  harness.prisma.$transaction = async () => {
    throw Object.assign(new Error('Concurrent unique idempotency key'), { code: 'P2002' });
  };
  const request = checkoutRequest({ idempotencyKey: harness.state.payment!.idempotencyKey });

  const result = await harness.service.createOrder(USER_ID, request);

  assert.equal('reused' in result && result.reused, true);
  assert.equal(result.order.id, ORDER_ID);
  assert.equal(harness.state.orderCreates, 0);
});

test('creates a Razorpay order through the mocked provider and reserves stock', async () => {
  const harness = createHarness();
  const result = await harness.service.createOrder(USER_ID, checkoutRequest({ paymentMethod: 'RAZORPAY' }));

  assert.equal('razorpay' in result && result.razorpay.orderId, 'rp_order_test');
  assert.equal(harness.state.providerOrderCreates, 1);
  assert.equal(harness.state.payment?.providerOrderId, 'rp_order_test');
  assert.deepEqual(harness.state.stock, { onHand: 10, reserved: 1 });
});

test('creates Razorpay orders without requiring webhook configuration', async () => {
  const harness = createHarness({ withoutWebhookSecret: true });

  const result = await harness.service.createOrder(USER_ID, checkoutRequest({ paymentMethod: 'RAZORPAY' }));

  assert.equal('razorpay' in result && result.razorpay.orderId, 'rp_order_test');
  assert.equal(harness.state.providerOrderCreates, 1);
  assert.deepEqual(harness.state.stock, { onHand: 10, reserved: 1 });
});

test('releases the reservation if Razorpay order initialization fails', async () => {
  const harness = createHarness();
  const provider = Reflect.get(harness.service, 'razorpay') as { orders: { create: () => Promise<unknown> } };
  provider.orders.create = async () => { throw new Error('mock provider unavailable'); };

  await assert.rejects(
    harness.service.createOrder(USER_ID, checkoutRequest({ paymentMethod: 'RAZORPAY' })),
  );
  assert.equal(harness.state.order?.status, 'CANCELLED');
  assert.equal(harness.state.payment?.status, 'FAILED');
  assert.deepEqual(harness.state.stock, { onHand: 10, reserved: 0 });
});

test('accepts a valid Razorpay signature and confirms captured payment exactly once without webhook configuration', async () => {
  const harness = createHarness({ existingPayment: true, withoutWebhookSecret: true });

  const first = await harness.service.verifyRazorpayPayment(USER_ID, verificationRequest(harness));
  const repeated = await harness.service.verifyRazorpayPayment(USER_ID, verificationRequest(harness));

  assert.equal(first.status, 'CAPTURED');
  assert.equal(repeated.status, 'CAPTURED');
  assert.equal(harness.state.payment?.status, 'CAPTURED');
  assert.equal(harness.state.order?.status, 'CONFIRMED');
  assert.deepEqual(harness.state.stock, { onHand: 9, reserved: 0 });
  assert.equal(harness.state.inventoryEvents.length, 1);
  assert.equal(harness.state.activityEvents.filter(event => event.eventType === CartActivityType.PURCHASE_COMPLETED).length, 1);
});

test('reports captured payment after reservation expiry as reconciliation, including on retry', async () => {
  const harness = createHarness({ existingPayment: true, reservationExpired: true, withoutWebhookSecret: true });

  const first = await harness.service.verifyRazorpayPayment(USER_ID, verificationRequest(harness));
  const repeated = await harness.service.verifyRazorpayPayment(USER_ID, verificationRequest(harness));

  assert.equal(first.status, 'RECONCILIATION_REQUIRED');
  assert.equal(repeated.status, 'RECONCILIATION_REQUIRED');
  assert.equal(harness.state.payment?.status, 'CAPTURED');
  assert.equal(harness.state.order?.status, 'CANCELLED');
  assert.deepEqual(harness.state.stock, { onHand: 10, reserved: 0 });
  assert.equal(harness.state.activityEvents.some(event => event.eventType === CartActivityType.PURCHASE_COMPLETED), false);
});

test('preserves reconciliation status when a concurrent capture wins the transaction race', async () => {
  const harness = createHarness({ existingPayment: true, orderStatus: 'CANCELLED', reservationExpired: true, withoutWebhookSecret: true });
  harness.state.payment!.status = 'CAPTURED';
  harness.prisma.$transaction = async () => {
    throw Object.assign(new Error('Concurrent transaction conflict'), { code: 'P2034' });
  };

  const result = await harness.service.verifyRazorpayPayment(USER_ID, verificationRequest(harness));

  assert.equal(result.status, 'RECONCILIATION_REQUIRED');
  assert.equal(harness.state.activityEvents.some(event => event.eventType === CartActivityType.PURCHASE_COMPLETED), false);
});

test('rejects an invalid Razorpay signature before fetching payment details', async () => {
  const harness = createHarness({ existingPayment: true, withoutWebhookSecret: true });
  const request = verificationRequest(harness, { razorpay_signature: '0'.repeat(64) });

  await assert.rejects(harness.service.verifyRazorpayPayment(USER_ID, request), BadRequestException);
  assert.equal(harness.state.providerFetches, 0);
  assert.equal(harness.state.payment?.status, 'CREATED');
});

test('rejects a provider payment associated with a different order or payment ID', async t => {
  await t.test('different payment ID', async () => {
    const harness = createHarness({ existingPayment: true, withoutWebhookSecret: true });
    harness.setProviderPayment({ id: 'rp_payment_other', order_id: 'rp_order_test', status: 'captured', amount: 10900, currency: 'INR', captured: true });
    await assert.rejects(harness.service.verifyRazorpayPayment(USER_ID, verificationRequest(harness)), BadRequestException);
  });
  await t.test('different provider order ID', async () => {
    const harness = createHarness({ existingPayment: true, withoutWebhookSecret: true });
    harness.setProviderPayment({ id: 'rp_payment_test', order_id: 'rp_order_other', status: 'captured', amount: 10900, currency: 'INR', captured: true });
    await assert.rejects(harness.service.verifyRazorpayPayment(USER_ID, verificationRequest(harness)), BadRequestException);
  });
});

test('rejects amount and currency mismatches', async t => {
  await t.test('amount mismatch', async () => {
    const harness = createHarness({ existingPayment: true, withoutWebhookSecret: true });
    harness.setProviderPayment({ id: 'rp_payment_test', order_id: 'rp_order_test', status: 'captured', amount: 10899, currency: 'INR', captured: true });
    await assert.rejects(harness.service.verifyRazorpayPayment(USER_ID, verificationRequest(harness)), BadRequestException);
    assert.equal(harness.state.payment?.status, 'CREATED');
  });
  await t.test('currency mismatch', async () => {
    const harness = createHarness({ existingPayment: true, withoutWebhookSecret: true });
    harness.setProviderPayment({ id: 'rp_payment_test', order_id: 'rp_order_test', status: 'captured', amount: 10900, currency: 'USD', captured: true });
    await assert.rejects(harness.service.verifyRazorpayPayment(USER_ID, verificationRequest(harness)), BadRequestException);
    assert.equal(harness.state.payment?.status, 'CREATED');
  });
});

test('failed and authorized payments do not confirm orders or deduct inventory', async t => {
  await t.test('failed payment retains its reservation for retry', async () => {
    const harness = createHarness({ existingPayment: true, withoutWebhookSecret: true });
    harness.setProviderPayment({ id: 'rp_payment_test', order_id: 'rp_order_test', status: 'failed', amount: 10900, currency: 'INR', captured: false });
    const result = await harness.service.verifyRazorpayPayment(USER_ID, verificationRequest(harness));
    assert.equal(result.status, 'FAILED');
    assert.equal(harness.state.order?.status, 'PAYMENT_PENDING');
    assert.equal(harness.state.payment?.status, 'FAILED');
    assert.deepEqual(harness.state.stock, { onHand: 10, reserved: 1 });
    assert.equal(harness.state.activityEvents.some(event => event.eventType === CartActivityType.PURCHASE_COMPLETED), false);
  });
  await t.test('authorized payment remains pending', async () => {
    const harness = createHarness({ existingPayment: true, withoutWebhookSecret: true });
    harness.setProviderPayment({ id: 'rp_payment_test', order_id: 'rp_order_test', status: 'authorized', amount: 10900, currency: 'INR', captured: false });
    const result = await harness.service.verifyRazorpayPayment(USER_ID, verificationRequest(harness));
    assert.equal(result.status, 'AUTHORIZED');
    assert.equal(harness.state.order?.status, 'PAYMENT_PENDING');
    assert.equal(harness.state.payment?.status, 'AUTHORIZED');
    assert.deepEqual(harness.state.stock, { onHand: 10, reserved: 1 });
  });
});

test('surfaces provider fetch failures without confirming payment', async () => {
  const harness = createHarness({ existingPayment: true, withoutWebhookSecret: true });
  harness.setProviderFetchError(new Error('mock provider timeout'));

  await assert.rejects(harness.service.verifyRazorpayPayment(USER_ID, verificationRequest(harness)), BadGatewayException);
  assert.equal(harness.state.payment?.status, 'CREATED');
  assert.equal(harness.state.order?.status, 'PAYMENT_PENDING');
});

test('accepts a valid captured webhook and treats repeated delivery as a duplicate', async () => {
  const harness = createHarness({ existingPayment: true });
  const body = {
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: 'rp_payment_test',
          order_id: 'rp_order_test',
          status: 'captured',
          amount: 10900,
          currency: 'INR',
          captured: true,
        },
      },
    },
  };
  const rawBody = Buffer.from(JSON.stringify(body));
  const signature = harness.signWebhook(rawBody);

  const first = await harness.service.handleRazorpayWebhook(rawBody, signature, 'evt_test_capture', body);
  const duplicate = await harness.service.handleRazorpayWebhook(rawBody, signature, 'evt_test_capture', body);

  assert.equal(first.captured, true);
  assert.equal(duplicate.duplicate, true);
  assert.equal(harness.state.providerFetches, 1);
  assert.equal(harness.state.inventoryEvents.length, 1);
  assert.equal(harness.state.activityEvents.filter(event => event.eventType === CartActivityType.PURCHASE_COMPLETED).length, 1);
});

test('rejects an invalid webhook signature before writing a webhook event', async () => {
  const harness = createHarness({ existingPayment: true });
  const body = { event: 'payment.captured', payload: {} };
  const rawBody = Buffer.from(JSON.stringify(body));

  await assert.rejects(
    harness.service.handleRazorpayWebhook(rawBody, '0'.repeat(64), 'evt_invalid', body),
    BadRequestException,
  );
  assert.equal(harness.state.webhookEvents.size, 0);
  assert.equal(harness.state.providerFetches, 0);
});

test('rejects webhook delivery when its signing secret is missing', async () => {
  const harness = createHarness({ existingPayment: true, withoutWebhookSecret: true });
  const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: {} }));

  await assert.rejects(
    harness.service.handleRazorpayWebhook(rawBody, harness.signWebhook(rawBody), 'evt_missing_secret', {}),
    ServiceUnavailableException,
  );
  assert.equal(harness.state.webhookEvents.size, 0);
});

test('records webhook processing errors and surfaces provider fetch failures', async () => {
  const harness = createHarness({ existingPayment: true });
  harness.setProviderFetchError(new Error('mock provider timeout'));
  const body = {
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'rp_payment_test', order_id: 'rp_order_test' } } },
  };
  const rawBody = Buffer.from(JSON.stringify(body));

  await assert.rejects(
    harness.service.handleRazorpayWebhook(rawBody, harness.signWebhook(rawBody), 'evt_fetch_error', body),
    BadGatewayException,
  );
  assert.equal(harness.state.webhookEvents.get('evt_fetch_error')?.processedAt, null);
  assert.match(harness.state.webhookEvents.get('evt_fetch_error')?.processingError ?? '', /Could not verify the payment/);
  assert.equal(harness.state.order?.status, 'PAYMENT_PENDING');
});

test('releases reserved stock atomically on cancellation and expiration', async t => {
  await t.test('customer cancellation', async () => {
    const harness = createHarness({ existingPayment: true, orderStatus: 'PAYMENT_PENDING' });
    const result = await harness.service.cancelOrder(USER_ID, ORDER_ID);
    assert.equal(result.status, 'CANCELLED');
    assert.deepEqual(harness.state.stock, { onHand: 10, reserved: 0 });
    assert.equal(harness.state.payment?.status, 'FAILED');
  });
  await t.test('reservation expiry', async () => {
    const harness = createHarness({ existingPayment: true, orderStatus: 'PAYMENT_PENDING', reservationExpired: true });
    const result = await harness.service.expireReservations(new Date());
    assert.deepEqual(result, { expired: 1 });
    assert.equal(harness.state.order?.status, 'CANCELLED');
    assert.deepEqual(harness.state.stock, { onHand: 10, reserved: 0 });
    assert.equal(harness.state.payment?.status, 'FAILED');
  });
});

test('continues expiring later orders after one reservation transaction fails', async () => {
  const now = new Date('2026-01-02T03:04:05.000Z');
  const attemptedOrders: string[] = [];
  const loggedErrors: string[] = [];
  let cancelledOrders = 0;
  const tx = {
    order: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        attemptedOrders.push(where.id);
        if (where.id === 'order-fails') throw new Error('mock transaction failure');
        return {
          id: where.id,
          status: 'PAYMENT_PENDING',
          reservationExpiresAt: new Date(now.getTime() - 1000),
          items: [],
          payments: [],
        };
      },
      update: async () => {
        cancelledOrders += 1;
        return {};
      },
    },
    payment: { updateMany: async () => ({ count: 1 }) },
    productVariant: { updateMany: async () => ({ count: 1 }) },
  };
  const prisma = {
    order: { findMany: async () => [{ id: 'order-fails' }, { id: 'order-expires' }] },
    $transaction: async (work: (client: typeof tx) => Promise<boolean>) => work(tx),
  };
  const service = new CheckoutService(prisma as never, { get: () => undefined } as never, {} as never);
  Reflect.set(service, 'logger', { error: (message: string) => loggedErrors.push(message) });

  const result = await service.expireReservations(now);

  assert.deepEqual(result, { expired: 1 });
  assert.deepEqual(attemptedOrders, ['order-fails', 'order-expires']);
  assert.equal(cancelledOrders, 1);
  assert.deepEqual(loggedErrors, ['Failed to expire reservation for order order-fails']);
});
