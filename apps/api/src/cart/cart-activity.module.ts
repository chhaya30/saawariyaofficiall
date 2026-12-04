import { Module } from '@nestjs/common';
import { CartActivityService } from './cart-activity.service';
import { CartAnalyticsService } from './cart-analytics.service';

@Module({
  providers: [CartActivityService, CartAnalyticsService],
  exports: [CartActivityService, CartAnalyticsService],
})
export class CartActivityModule {}
