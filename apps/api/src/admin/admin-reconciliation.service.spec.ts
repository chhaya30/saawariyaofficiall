import assert from 'node:assert/strict';
import test from 'node:test';
import { AdminService } from './admin.service';

test('lists captured payments flagged for reconciliation or attached to cancelled orders', async () => {
  const updatedAt = new Date('2026-01-02T03:04:05.000Z');
  let query: unknown;
  const payments = [
    {
      id: 'payment-flagged',
      provider: 'RAZORPAY',
      providerPaymentId: 'rp-payment-1',
      amount: 125,
      currency: 'INR',
      rawEvent: { reconciliationRequired: true },
      updatedAt,
      order: {
        id: 'order-1',
        orderNumber: 'SAW-1',
        status: 'CONFIRMED',
        grandTotal: 125,
        currency: 'INR',
        user: { name: 'Customer One', email: 'one@example.test' },
      },
    },
    {
      id: 'payment-cancelled',
      provider: 'RAZORPAY',
      providerPaymentId: 'rp-payment-2',
      amount: 225,
      currency: 'INR',
      rawEvent: null,
      updatedAt,
      order: {
        id: 'order-2',
        orderNumber: 'SAW-2',
        status: 'CANCELLED',
        grandTotal: 225,
        currency: 'INR',
        user: { name: 'Customer Two', email: 'two@example.test' },
      },
    },
  ];
  const service = new AdminService({
    payment: {
      findMany: async (args: unknown) => {
        query = args;
        return payments;
      },
    },
  } as never, {} as never);

  const result = await service.listPaymentsNeedingReconciliation();

  assert.deepEqual(query, {
    where: {
      status: 'CAPTURED',
      OR: [
        { rawEvent: { path: ['reconciliationRequired'], equals: true } },
        { order: { is: { status: 'CANCELLED' } } },
      ],
    },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      provider: true,
      providerPaymentId: true,
      amount: true,
      currency: true,
      rawEvent: true,
      updatedAt: true,
      order: {
        select: {
          id: true,
          orderNumber: true,
          status: true,
          grandTotal: true,
          currency: true,
          user: { select: { name: true, email: true } },
        },
      },
    },
  });
  assert.deepEqual(result.map(payment => payment.reasons), [
    ['RECONCILIATION_REQUIRED'],
    ['ORDER_CANCELLED'],
  ]);
  assert.equal('rawEvent' in result[0], false);
});
