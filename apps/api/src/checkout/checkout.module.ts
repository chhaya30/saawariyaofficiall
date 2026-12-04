import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { CheckoutController } from './checkout.controller';
import { CheckoutService } from './checkout.service';
import { ReservationExpiryWorker } from './reservation-expiry.worker';
import { CartActivityModule } from '../cart/cart-activity.module';

@Module({
  imports: [
    CartActivityModule,
    JwtModule.registerAsync({ useFactory: (config: ConfigService) => ({ secret: config.get<string>('JWT_SECRET') }), inject: [ConfigService] }),
  ],
  controllers: [CheckoutController],
  providers: [CheckoutService, ReservationExpiryWorker],
  exports: [CheckoutService],
})
export class CheckoutModule {}
