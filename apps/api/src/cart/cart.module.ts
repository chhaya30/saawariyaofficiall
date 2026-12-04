import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';
import { CartActivityModule } from './cart-activity.module';
import { GuestCartActivityController } from './guest-cart-activity.controller';
@Module({
  imports: [
    CartActivityModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),
  ],
  controllers: [CartController, GuestCartActivityController],
  providers: [CartService],
})
export class CartModule {}
