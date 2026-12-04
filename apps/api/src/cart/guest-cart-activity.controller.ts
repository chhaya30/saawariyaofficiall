import { Body, Controller, Post } from '@nestjs/common';
import { CartActivityService } from './cart-activity.service';
import { GuestCartActivityBatchDto } from './dto/cart-activity.dto';

@Controller('cart/activity')
export class GuestCartActivityController {
  constructor(private readonly activity: CartActivityService) {}

  @Post('guest')
  record(@Body() dto: GuestCartActivityBatchDto) {
    return this.activity.recordGuestEvents(dto.events);
  }
}
