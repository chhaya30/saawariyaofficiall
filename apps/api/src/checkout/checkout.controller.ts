import { Body, Controller, Get, Headers, Post, Req, UseGuards, Param, ParseUUIDPipe } from '@nestjs/common';
import { Request } from 'express';
import { CheckoutService } from './checkout.service';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { VerifyRazorpayPaymentDto } from './dto/verify-razorpay-payment.dto';
import { JwtAuthGuard, AuthenticatedRequest } from '../common/guards/jwt-auth.guard';

@Controller()
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Post('payments/razorpay/webhook')
  webhook(@Req() req: Request & { rawBody?: Buffer }, @Headers('x-razorpay-signature') signature?: string, @Headers('x-razorpay-event-id') eventId?: string, @Body() body?: any) {
    return this.checkout.handleRazorpayWebhook(req.rawBody, signature, eventId, body);
  }

  @Post('checkout')
  @UseGuards(JwtAuthGuard)
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateCheckoutDto) {
    return this.checkout.createOrder(req.user.sub, dto);
  }

  @Post('payments/razorpay/verify')
  @UseGuards(JwtAuthGuard)
  verifyRazorpayPayment(@Req() req: AuthenticatedRequest, @Body() dto: VerifyRazorpayPaymentDto) {
    return this.checkout.verifyRazorpayPayment(req.user.sub, dto);
  }

  @Post('orders/:id/cancel')
  @UseGuards(JwtAuthGuard)
  cancel(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) { return this.checkout.cancelOrder(req.user.sub, id); }

  @Get('orders')
  @UseGuards(JwtAuthGuard)
  orders(@Req() req: AuthenticatedRequest) { return this.checkout.listOrders(req.user.sub); }

  @Get('orders/:id')
  @UseGuards(JwtAuthGuard)
  order(@Req() req: AuthenticatedRequest, @Param('id', new ParseUUIDPipe()) id: string) { return this.checkout.getOrder(req.user.sub, id); }
}
