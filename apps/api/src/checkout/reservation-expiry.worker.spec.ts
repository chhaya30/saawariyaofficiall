import assert from 'node:assert/strict';
import { ConfigService } from '@nestjs/config';
import test from 'node:test';
import { CheckoutService } from './checkout.service';
import { ReservationExpiryWorker } from './reservation-expiry.worker';

function createCheckout(onSweep: () => void): CheckoutService {
  const checkout = Object.create(CheckoutService.prototype) as CheckoutService;
  checkout.expireReservations = async () => {
    onSweep();
    return { expired: 0 };
  };
  return checkout;
}

test('disabled worker does not schedule or run an expiry sweep', (t) => {
  let sweeps = 0;
  const config = new ConfigService({ RESERVATION_EXPIRY_WORKER_ENABLED: ' FALSE ' });
  const worker = new ReservationExpiryWorker(createCheckout(() => sweeps++), config);
  const setIntervalMock = t.mock.method(globalThis, 'setInterval');

  worker.onModuleInit();
  worker.onModuleDestroy();

  assert.equal(sweeps, 0);
  assert.equal(setIntervalMock.mock.callCount(), 0);
});

test('enabled worker runs the initial sweep and clears its timer on destroy', (t) => {
  let sweeps = 0;
  const config = new ConfigService({ RESERVATION_EXPIRY_WORKER_ENABLED: 'true' });
  const worker = new ReservationExpiryWorker(createCheckout(() => sweeps++), config);
  const timer = setTimeout(() => {}, 60_000);
  timer.unref();
  const setIntervalMock = t.mock.method(globalThis, 'setInterval', () => timer);
  const clearIntervalMock = t.mock.method(globalThis, 'clearInterval');

  try {
    worker.onModuleInit();
    worker.onModuleDestroy();

    assert.equal(sweeps, 1);
    assert.equal(setIntervalMock.mock.callCount(), 1);
    assert.equal(clearIntervalMock.mock.callCount(), 1);
    assert.equal(clearIntervalMock.mock.calls[0]?.arguments[0], timer);
  } finally {
    clearTimeout(timer);
  }
});
