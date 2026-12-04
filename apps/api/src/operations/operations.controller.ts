import { Body, Controller, Get, Post, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { JwtAuthGuard, AuthenticatedRequest } from '../common/guards/jwt-auth.guard';
import { OperationsService } from './operations.service';
import { AdjustInventoryDto } from './dto/adjust-inventory.dto';
import { StoreSaleDto } from './dto/store-sale.dto';
import { CheckoutService } from '../checkout/checkout.service';

@Controller('operations')
@UseGuards(JwtAuthGuard)
export class OperationsController {
  constructor(private readonly operations: OperationsService, private readonly checkout: CheckoutService) {}
  private staff(req: AuthenticatedRequest) { if (!['ADMIN', 'STAFF'].includes(req.user.role)) throw new ForbiddenException('Staff access required'); }
  @Get('dashboard') dashboard(@Req() req: AuthenticatedRequest) { this.staff(req); return this.operations.dashboard(); }
  @Post('reservations/expire') expireReservations(@Req() req: AuthenticatedRequest) { this.staff(req); return this.checkout.expireReservations(); }
  @Get('inventory') inventory(@Req() req: AuthenticatedRequest) { this.staff(req); return this.operations.inventory(); }
  @Post('inventory/adjust') adjust(@Req() req: AuthenticatedRequest, @Body() dto: AdjustInventoryDto) { this.staff(req); return this.operations.adjustInventory(req.user.sub, dto.variantId, dto.delta, dto.note); }
  @Post('store-sales') storeSale(@Req() req: AuthenticatedRequest, @Body() dto: StoreSaleDto) { this.staff(req); return this.operations.createStoreSale(req.user.sub, dto.variantId, dto.quantity, dto.note); }
}
