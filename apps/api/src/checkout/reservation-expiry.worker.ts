import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CheckoutService } from './checkout.service';
@Injectable()
export class ReservationExpiryWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private readonly logger = new Logger(ReservationExpiryWorker.name);
  constructor(private readonly checkout: CheckoutService, private readonly config: ConfigService) {}
  onModuleInit() {
    if (this.config.get<string>('RESERVATION_EXPIRY_WORKER_ENABLED')?.trim().toLowerCase() === 'false') {
      this.logger.log('Reservation expiry worker disabled by configuration.');
      return;
    }
    // Local single-process worker. For horizontally scaled production, run this as a singleton queue worker.
    this.timer = setInterval(() => { void this.checkout.expireReservations().catch(error => this.logger.error('Reservation expiry sweep failed', error?.stack)); }, 60_000);
    this.timer.unref?.();
    void this.checkout.expireReservations().catch(error => this.logger.error('Initial reservation expiry sweep failed', error?.stack));
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
}
