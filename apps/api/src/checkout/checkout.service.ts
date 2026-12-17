import { BadGatewayException, BadRequestException, ConflictException, Injectable, InternalServerErrorException, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { isUUID } from 'class-validator';
import { CartActivityType, Prisma } from '@prisma/client';
import Razorpay = require('razorpay');
import { PrismaService } from '../prisma/prisma.service';
import { CartActivityService } from '../cart/cart-activity.service';
import { CreateCheckoutDto, MAX_CHECKOUT_LINES } from './dto/create-checkout.dto';
import { VerifyRazorpayPaymentDto } from './dto/verify-razorpay-payment.dto';

type RazorpayPaymentSnapshot = {
  id: string;
  order_id: string;
  status: string;
  amount: number | string;
  currency: string;
  captured?: boolean;
};

type CheckoutPaymentWithOrder = Prisma.PaymentGetPayload<{
  include: { order: { include: { items: true } } };
}>;

@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);
  private razorpay?: Razorpay;
  private readonly razorpayKeyId?: string;
  private readonly razorpayKeySecret?: string;
  private readonly razorpayWebhookSecret?: string;
  private readonly codMaxOrderInr: number;
  private readonly codMaxOpenOrders: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly activity: CartActivityService,
  ) {
    this.razorpayKeyId = this.config.get<string>('RAZORPAY_KEY_ID')?.trim();
    this.razorpayKeySecret = this.config.get<string>('RAZORPAY_KEY_SECRET')?.trim();
    this.razorpayWebhookSecret = this.config.get<string>('RAZORPAY_WEBHOOK_SECRET')?.trim();
    this.codMaxOrderInr = this.readPositiveConfig('COD_MAX_ORDER_INR', 10000);
    this.codMaxOpenOrders = this.readPositiveConfig('COD_MAX_OPEN_ORDERS', 3, true);
    if (this.razorpayKeyId && this.razorpayKeySecret) {
      this.razorpay = new Razorpay({ key_id: this.razorpayKeyId, key_secret: this.razorpayKeySecret });
    }
  }

  async createOrder(userId: string, dto: CreateCheckoutDto) {
    if (typeof dto.idempotencyKey !== 'string' || !isUUID(dto.idempotencyKey, '4')) {
      throw new BadRequestException('idempotencyKey is required and must be a UUID v4');
    }
    if (dto.paymentMethod === 'RAZORPAY' && !this.isRazorpayClientConfigured()) {
      throw new ServiceUnavailableException('Online payments are not fully configured. Configure Razorpay key ID and key secret or choose COD.');
    }
    const idempotencyKey = dto.idempotencyKey.toLowerCase();
    const existingPayment = await this.prisma.payment.findUnique({
      where: { idempotencyKey },
      include: { order: { include: { items: true } } },
    });
    if (existingPayment) {
      return this.reuseExistingCheckout(existingPayment, userId, dto);
    }

    if (dto.items.length > MAX_CHECKOUT_LINES) {
      throw new BadRequestException(`An order can contain up to ${MAX_CHECKOUT_LINES} different items. Remove some items to continue.`);
    }
    const uniqueVariants = new Set(dto.items.map((item) => item.variantId));
    if (uniqueVariants.size !== dto.items.length) throw new BadRequestException('Combine duplicate variants into one line item');

    const createCheckout = () => this.prisma.$transaction(async (tx) => {
      const variants = await tx.productVariant.findMany({
        where: { id: { in: dto.items.map((item) => item.variantId) }, isActive: true, product: { status: 'ACTIVE' } },
        include: { product: true },
      });
      if (variants.length !== dto.items.length) throw new NotFoundException('One or more product variants are unavailable');

      let subtotalCents = 0;
      const snapshots = dto.items.map((item) => {
        const variant = variants.find((entry) => entry.id === item.variantId)!;
        const price = variant.price ?? variant.product.basePrice;
        const unitCents = Math.round(Number(price) * 100);
        subtotalCents += unitCents * item.quantity;
        return { variant, quantity: item.quantity, unitCents };
      });
      const shippingCents = subtotalCents >= 299900 ? 0 : 9900;
      const taxCents = 0; // Configure a tax policy before charging tax in production.
      const totalCents = subtotalCents + shippingCents + taxCents;

      if (dto.paymentMethod === 'COD') {
        if (totalCents > Math.round(this.codMaxOrderInr * 100)) {
          const limit = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(this.codMaxOrderInr);
          throw new BadRequestException(`Cash on delivery is available for order totals up to ₹${limit}. Choose online payment or adjust your bag.`);
        }
        const openCodOrders = await tx.order.count({
          where: {
            userId,
            status: { in: ['CONFIRMED', 'PROCESSING', 'SHIPPED'] },
            payments: { some: { provider: 'COD' } },
          },
        });
        if (openCodOrders >= this.codMaxOpenOrders) {
          throw new BadRequestException(`You have reached the limit of ${this.codMaxOpenOrders} open cash-on-delivery orders. Complete or cancel an order before placing another.`);
        }
      }

      for (const line of snapshots) {
        const changed = await tx.$executeRaw`UPDATE "ProductVariant" SET "reserved" = "reserved" + ${line.quantity}, "updatedAt" = NOW() WHERE "id" = ${line.variant.id}::uuid AND "isActive" = TRUE AND "onHand" - "reserved" >= ${line.quantity}`;
        if (changed !== 1) throw new ConflictException(`Insufficient stock for ${line.variant.product.name}`);
      }

      const orderNumber = `SAW-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const order = await tx.order.create({
        data: {
          orderNumber, userId, status: 'PAYMENT_PENDING', subtotal: subtotalCents / 100,
          shippingTotal: shippingCents / 100, taxTotal: taxCents / 100, grandTotal: totalCents / 100,
          shippingAddress: { ...dto.shippingAddress, country: dto.shippingAddress.country ?? 'India' },
          reservationExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
          items: { create: snapshots.map((line) => ({
            productId: line.variant.productId, variantId: line.variant.id, productName: line.variant.product.name,
            sku: line.variant.sku, quantity: line.quantity, unitPrice: line.unitCents / 100,
            lineTotal: (line.unitCents * line.quantity) / 100,
          })) },
        }, include: { items: true },
      });
      const payment = await tx.payment.create({
        data: { orderId: order.id, provider: dto.paymentMethod, status: 'CREATED', amount: totalCents / 100, currency: 'INR', idempotencyKey },
      });
      const cart = await tx.cart.findUnique({ where: { userId }, select: { id: true } });
      await this.activity.recordOrderEvents(tx, {
        eventType: CartActivityType.CHECKOUT_STARTED,
        cartId: cart?.id ?? null,
        customerId: userId,
        orderId: order.id,
        lines: order.items.map(item => ({
          lineId: item.id,
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
        })),
        occurredAt: order.createdAt,
      });
      return { order, payment, totalCents };
    }, { isolationLevel: 'Serializable' });
    let created: Awaited<ReturnType<typeof createCheckout>>;
    try {
      created = await createCheckout();
    } catch (error) {
      if (!this.isPrismaErrorCode(error, 'P2002') && !this.isPrismaErrorCode(error, 'P2034')) {
        throw error;
      }
      const racedPayment = await this.prisma.payment.findUnique({
        where: { idempotencyKey },
        include: { order: { include: { items: true } } },
      });
      if (!racedPayment) throw error;
      return this.reuseExistingCheckout(racedPayment, userId, dto);
    }

    if (dto.paymentMethod === 'COD') {
      return this.confirmCod(created.order.id, userId, created.payment.id);
    }

    try {
      const rpOrder = await this.razorpay!.orders.create({ amount: created.totalCents, currency: 'INR', receipt: created.order.orderNumber, notes: { orderId: created.order.id, paymentId: created.payment.id } });
      const payment = await this.prisma.payment.update({ where: { id: created.payment.id }, data: { providerOrderId: rpOrder.id } });
      return { order: created.order, payment, razorpay: { keyId: this.razorpayKeyId, orderId: rpOrder.id, amount: created.totalCents, currency: 'INR' } };
    } catch {
      await this.releaseReservation(created.order.id, 'PAYMENT_SETUP_FAILED');
      throw new InternalServerErrorException('Could not initialize payment. Inventory reservation was released.');
    }
  }

  private async reuseExistingCheckout(
    existingPayment: CheckoutPaymentWithOrder,
    userId: string,
    dto: CreateCheckoutDto,
  ) {
    if (existingPayment.order.userId !== userId) {
      throw new ConflictException('Idempotency key already used');
    }
    if (!this.checkoutRequestMatches(existingPayment, dto)) {
      throw new ConflictException('Idempotency key already used for a different checkout request');
    }
    if (existingPayment.provider === 'COD') {
      if (existingPayment.order.status === 'CONFIRMED') {
        return { order: existingPayment.order, payment: existingPayment, reused: true };
      }
      if (existingPayment.order.status === 'PAYMENT_PENDING') {
        const confirmed = await this.confirmCod(existingPayment.orderId, userId, existingPayment.id);
        return { ...confirmed, reused: true };
      }
      throw new ConflictException('This COD checkout has ended. Start a new checkout before retrying.');
    }
    if (existingPayment.provider === 'RAZORPAY') {
      if (existingPayment.status === 'CAPTURED' && existingPayment.order.status === 'CONFIRMED') {
        return { order: existingPayment.order, payment: existingPayment, reused: true, paid: true };
      }
      if (existingPayment.order.status !== 'PAYMENT_PENDING' ||
        !existingPayment.order.reservationExpiresAt ||
        existingPayment.order.reservationExpiresAt <= new Date()) {
        throw new ConflictException('This checkout has ended. Start a new checkout before paying.');
      }
      if (!existingPayment.providerOrderId) {
        throw new ConflictException('Payment initialization is still in progress. Retry this checkout shortly.');
      }
      return {
        order: existingPayment.order,
        payment: existingPayment,
        reused: true,
        razorpay: {
          keyId: this.razorpayKeyId,
          orderId: existingPayment.providerOrderId,
          amount: Math.round(Number(existingPayment.amount) * 100),
          currency: existingPayment.currency,
        },
      };
    }
    throw new ConflictException('This checkout request already exists but payment initialization is incomplete. Check order history before retrying.');
  }

  private checkoutRequestMatches(
    existingPayment: CheckoutPaymentWithOrder,
    dto: CreateCheckoutDto,
  ) {
    if (existingPayment.provider !== dto.paymentMethod) return false;
    const existingItems = existingPayment.order.items
      .map(item => ({ variantId: item.variantId, quantity: item.quantity }))
      .sort((left, right) => String(left.variantId).localeCompare(String(right.variantId)));
    const requestedItems = dto.items
      .map(item => ({ variantId: item.variantId, quantity: item.quantity }))
      .sort((left, right) => left.variantId.localeCompare(right.variantId));
    if (JSON.stringify(existingItems) !== JSON.stringify(requestedItems)) return false;

    const address = existingPayment.order.shippingAddress;
    if (typeof address !== 'object' || address === null || Array.isArray(address)) return false;
    const savedAddress = address as Record<string, unknown>;
    const requestedAddress = dto.shippingAddress;
    return savedAddress.fullName === requestedAddress.fullName &&
      savedAddress.phone === requestedAddress.phone &&
      savedAddress.line1 === requestedAddress.line1 &&
      (savedAddress.line2 ?? undefined) === (requestedAddress.line2 || undefined) &&
      savedAddress.city === requestedAddress.city &&
      savedAddress.state === requestedAddress.state &&
      savedAddress.postalCode === requestedAddress.postalCode &&
      (savedAddress.country ?? 'India') === (requestedAddress.country ?? 'India');
  }

  private async confirmCod(orderId: string, userId: string, paymentId: string) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const order = await tx.order.findFirst({ where: { id: orderId, userId }, include: { items: true } });
        if (!order) throw new NotFoundException('Order not found');
        const payment = await tx.payment.findUnique({ where: { id: paymentId } });
        if (!payment || payment.orderId !== orderId || payment.provider !== 'COD') {
          throw new ConflictException('COD payment is not associated with this order');
        }
        if (order.status === 'CONFIRMED') return { order, payment };
        if (order.status !== 'PAYMENT_PENDING') throw new ConflictException('COD order cannot be confirmed in its current state');

        const claimed = await tx.order.updateMany({
          where: { id: orderId, userId, status: 'PAYMENT_PENDING' },
          data: { status: 'CONFIRMED' },
        });
        if (claimed.count !== 1) {
          const current = await tx.order.findFirst({ where: { id: orderId, userId }, include: { items: true } });
          if (current?.status === 'CONFIRMED') {
            return { order: current, payment: await tx.payment.findUnique({ where: { id: paymentId } }) };
          }
          throw new ConflictException('COD order confirmation is already in progress');
        }

        for (const item of order.items) {
          if (!item.variantId) throw new ConflictException('COD order is missing its inventory variant');
          const changed = await tx.productVariant.updateMany({
            where: { id: item.variantId, onHand: { gte: item.quantity }, reserved: { gte: item.quantity } },
            data: { onHand: { decrement: item.quantity }, reserved: { decrement: item.quantity } },
          });
          if (changed.count !== 1) throw new ConflictException('Inventory reservation is inconsistent; COD order requires reconciliation');
          await tx.inventoryEvent.create({
            data: {
              variantId: item.variantId,
              eventType: 'SALE_COD',
              quantity: -item.quantity,
              reference: order.orderNumber,
              note: 'COD order accepted',
              actorUserId: userId,
            },
          });
        }

        const confirmed = await tx.order.findFirst({ where: { id: orderId, userId }, include: { items: true } });
        if (!confirmed) throw new NotFoundException('Order not found');
        const confirmedPayment = await tx.payment.findUnique({ where: { id: paymentId } });
        if (!confirmedPayment) throw new ConflictException('COD payment is missing');
        const cart = await tx.cart.findUnique({ where: { userId }, select: { id: true } });
        await this.activity.recordOrderEvents(tx, {
          eventType: CartActivityType.PURCHASE_COMPLETED,
          cartId: cart?.id ?? null,
          customerId: userId,
          orderId,
          lines: confirmed.items.map(item => ({
            lineId: item.id,
            productId: item.productId,
            variantId: item.variantId,
            quantity: item.quantity,
          })),
          occurredAt: confirmed.updatedAt,
        });
        return { order: confirmed, payment: confirmedPayment };
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (this.isPrismaErrorCode(error, 'P2034')) {
        const [order, payment] = await Promise.all([
          this.prisma.order.findFirst({ where: { id: orderId, userId }, include: { items: true } }),
          this.prisma.payment.findUnique({ where: { id: paymentId } }),
        ]);
        if (order?.status === 'CONFIRMED' && payment?.provider === 'COD' && payment.orderId === orderId) {
          return { order, payment };
        }
      }
      throw error;
    }
  }

  async verifyRazorpayPayment(userId: string, dto: VerifyRazorpayPaymentDto) {
    this.assertRazorpayClientConfigured();
    const payment = await this.prisma.payment.findFirst({
      where: { provider: 'RAZORPAY', providerOrderId: dto.razorpay_order_id, order: { userId } },
      include: { order: true },
    });
    if (!payment) throw new NotFoundException('Payment order not found');

    const expected = createHmac('sha256', this.razorpayKeySecret!)
      .update(`${dto.razorpay_order_id}|${dto.razorpay_payment_id}`)
      .digest();
    const received = Buffer.from(dto.razorpay_signature, 'hex');
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
      throw new BadRequestException('Invalid payment signature');
    }

    const providerPayment = await this.fetchRazorpayPayment(dto.razorpay_payment_id);
    if (providerPayment.id !== dto.razorpay_payment_id) {
      throw new BadRequestException('Razorpay returned a different payment than requested');
    }
    this.assertPaymentMatches(payment, providerPayment, dto.razorpay_order_id);
    const safeEvent = this.safePaymentEvent('checkout.verification', providerPayment);

    if (providerPayment.status === 'captured' && providerPayment.captured !== false) {
      const outcome = await this.finalizeCapturedPayment(providerPayment, safeEvent);
      return {
        ...outcome,
        status: 'reconciliationRequired' in outcome ? 'RECONCILIATION_REQUIRED' : 'CAPTURED',
        orderId: payment.orderId,
      };
    }
    if (providerPayment.status === 'failed') {
      const outcome = await this.recordFailedPayment(providerPayment, safeEvent);
      return { ...outcome, status: 'duplicate' in outcome ? 'CAPTURED' : 'FAILED', orderId: payment.orderId };
    }
    if (providerPayment.status === 'authorized' || providerPayment.status === 'created') {
      await this.recordAuthorizedPayment(providerPayment, safeEvent);
      return { status: providerPayment.status.toUpperCase(), orderId: payment.orderId };
    }
    return { status: providerPayment.status.toUpperCase(), orderId: payment.orderId };
  }

  async handleRazorpayWebhook(rawBody: Buffer | undefined, signature: string | undefined, eventId: string | undefined, body: unknown) {
    const secret = this.razorpayWebhookSecret;
    if (!rawBody || !signature || !secret) {
      throw new ServiceUnavailableException('Razorpay webhook verification is not configured');
    }
    const expected = createHmac('sha256', secret).update(rawBody).digest();
    const received = /^[a-fA-F0-9]{64}$/.test(signature) ? Buffer.from(signature, 'hex') : Buffer.alloc(0);
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
      throw new BadRequestException('Invalid webhook signature');
    }

    const payload = body && typeof body === 'object' ? body as Record<string, unknown> : {};
    const event = typeof payload.event === 'string' ? payload.event.slice(0, 100) : 'unknown';
    const paymentContainer = payload.payload && typeof payload.payload === 'object'
      ? (payload.payload as Record<string, unknown>).payment : undefined;
    const entity = paymentContainer && typeof paymentContainer === 'object'
      ? (paymentContainer as Record<string, unknown>).entity : undefined;
    const entityRecord = entity && typeof entity === 'object' ? entity as Record<string, unknown> : {};
    const providerOrderId = typeof entityRecord.order_id === 'string' ? entityRecord.order_id : '';
    const providerPaymentId = typeof entityRecord.id === 'string' ? entityRecord.id : '';
    const stableEventId = eventId?.trim() || createHash('sha256').update(rawBody).digest('hex');
    if (stableEventId.length > 255) throw new BadRequestException('Invalid webhook event ID');

    const reportedPayment: RazorpayPaymentSnapshot = {
      id: providerPaymentId,
      order_id: providerOrderId,
      status: typeof entityRecord.status === 'string' ? entityRecord.status : '',
      amount: typeof entityRecord.amount === 'number' || typeof entityRecord.amount === 'string' ? entityRecord.amount : NaN,
      currency: typeof entityRecord.currency === 'string' ? entityRecord.currency : '',
      captured: typeof entityRecord.captured === 'boolean' ? entityRecord.captured : undefined,
    };
    const eventPayload = {
      event,
      payment: providerPaymentId ? this.safePaymentEvent(event, reportedPayment) : null,
    };

    try {
      await this.prisma.webhookEvent.create({
        data: { providerEventId: stableEventId, eventType: event, payload: eventPayload },
      });
    } catch (error) {
      if (!this.isUniqueViolation(error)) throw error;
      const prior = await this.prisma.webhookEvent.findUnique({ where: { providerEventId: stableEventId } });
      if (prior?.processedAt) return { received: true, duplicate: true };
    }

    try {
      let outcome: {
        ignored?: boolean;
        duplicate?: boolean;
        reconciliationRequired?: boolean;
        captured?: boolean;
        failed?: boolean;
      } = { ignored: true };
      if (providerOrderId && providerPaymentId && ['payment.captured', 'payment.failed'].includes(event)) {
        const providerPayment = await this.fetchRazorpayPayment(providerPaymentId);
        if (providerPayment.id !== providerPaymentId) {
          throw new BadRequestException('Razorpay returned a different payment than requested');
        }
        this.assertPaymentMatchesProviderOrder(providerPayment, providerOrderId);
        const safeEvent = this.safePaymentEvent(event, providerPayment);

        if (event === 'payment.captured' && providerPayment.status === 'captured' && providerPayment.captured !== false) {
          outcome = await this.finalizeCapturedPayment(providerPayment, safeEvent);
        } else if (event === 'payment.failed' && providerPayment.status === 'failed') {
          outcome = await this.recordFailedPayment(providerPayment, safeEvent);
        }
      }

      await this.prisma.webhookEvent.update({
        where: { providerEventId: stableEventId },
        data: { processedAt: new Date() },
      });
      return { received: true, ...outcome };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Webhook processing failed';
      await this.prisma.webhookEvent.update({
        where: { providerEventId: stableEventId },
        data: { processingError: message.slice(0, 2000) },
      });
      throw error;
    }
  }

  private isRazorpayClientConfigured() {
    return !!(this.razorpay && this.razorpayKeyId && this.razorpayKeySecret);
  }

  private assertRazorpayClientConfigured() {
    if (!this.isRazorpayClientConfigured()) {
      throw new ServiceUnavailableException('Razorpay key ID and key secret must be configured on the API');
    }
  }

  private async fetchRazorpayPayment(paymentId: string): Promise<RazorpayPaymentSnapshot> {
    this.assertRazorpayClientConfigured();
    try {
      const payment = await this.razorpay!.payments.fetch(paymentId);
      return {
        id: payment.id,
        order_id: payment.order_id,
        status: payment.status,
        amount: payment.amount,
        currency: payment.currency,
        captured: payment.captured,
      };
    } catch {
      throw new BadGatewayException('Could not verify the payment with Razorpay');
    }
  }

  private assertPaymentMatchesProviderOrder(payment: RazorpayPaymentSnapshot, providerOrderId: string) {
    if (!payment.id || !payment.order_id || payment.order_id !== providerOrderId ||
      !Number.isSafeInteger(Number(payment.amount)) || Number(payment.amount) <= 0 ||
      !payment.currency) {
      throw new BadRequestException('Razorpay payment details do not match the order');
    }
  }

  private assertPaymentMatches(
    payment: {
      providerOrderId: string | null;
      amount: { toString(): string } | number;
      currency: string;
      order: { grandTotal: { toString(): string } | number; currency: string };
    },
    providerPayment: RazorpayPaymentSnapshot,
    providerOrderId: string,
  ) {
    this.assertPaymentMatchesProviderOrder(providerPayment, providerOrderId);
    const expectedCents = Math.round(Number(payment.amount) * 100);
    if (payment.providerOrderId !== providerOrderId || Number(providerPayment.amount) !== expectedCents ||
      providerPayment.currency !== payment.currency ||
      Number(payment.amount) !== Number(payment.order.grandTotal) ||
      payment.currency !== payment.order.currency) {
      throw new BadRequestException('Razorpay payment amount or currency does not match the order');
    }
  }

  private safePaymentEvent(event: string, payment: RazorpayPaymentSnapshot) {
    return {
      event,
      payment: {
        id: payment.id,
        order_id: payment.order_id,
        status: payment.status,
        amount: payment.amount,
        currency: payment.currency,
        captured: payment.captured ?? null,
      },
    };
  }

  private async recordAuthorizedPayment(providerPayment: RazorpayPaymentSnapshot, safeEvent: object) {
    return this.prisma.$transaction(async tx => {
      const payment = await tx.payment.findFirst({
        where: { provider: 'RAZORPAY', providerOrderId: providerPayment.order_id },
        include: { order: true },
      });
      if (!payment) return { ignored: true };
      this.assertPaymentMatches(payment, providerPayment, providerPayment.order_id);
      if (payment.status === 'CAPTURED') return { duplicate: true };
      if (payment.order.status !== 'PAYMENT_PENDING') return { ignored: true };
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'AUTHORIZED', providerPaymentId: providerPayment.id, rawEvent: safeEvent },
      });
      return { authorized: true };
    }, { isolationLevel: 'Serializable' });
  }

  private async recordFailedPayment(providerPayment: RazorpayPaymentSnapshot, safeEvent: object) {
    return this.prisma.$transaction(async tx => {
      const payment = await tx.payment.findFirst({
        where: { provider: 'RAZORPAY', providerOrderId: providerPayment.order_id },
        include: { order: true },
      });
      if (!payment) return { ignored: true };
      this.assertPaymentMatches(payment, providerPayment, providerPayment.order_id);
      if (payment.status === 'CAPTURED') return { duplicate: true };
      if (payment.order.status !== 'PAYMENT_PENDING') return { ignored: true };

      // A failed attempt can be followed by another attempt against the same Razorpay order.
      // Keep the reservation until the customer cancels or it expires.
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED', providerPaymentId: providerPayment.id, rawEvent: safeEvent },
      });
      return { failed: true };
    }, { isolationLevel: 'Serializable' });
  }

  private async finalizeCapturedPayment(providerPayment: RazorpayPaymentSnapshot, safeEvent: object) {
    try {
      return await this.prisma.$transaction(async tx => {
      const payment = await tx.payment.findFirst({
        where: { provider: 'RAZORPAY', providerOrderId: providerPayment.order_id },
        include: { order: { include: { items: true } } },
      });
      if (!payment) return { ignored: true };
      this.assertPaymentMatches(payment, providerPayment, providerPayment.order_id);
      if (payment.status === 'CAPTURED') {
        const completedStatuses = ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'RETURNED'];
        return completedStatuses.includes(payment.order.status)
          ? { duplicate: true }
          : { duplicate: true, reconciliationRequired: true };
      }

      const expired = !payment.order.reservationExpiresAt || payment.order.reservationExpiresAt <= new Date();
      if (payment.order.status !== 'PAYMENT_PENDING' || expired) {
        if (payment.order.status === 'PAYMENT_PENDING') {
          await this.releaseReservedInventory(tx, payment.order.items);
          await tx.order.update({
            where: { id: payment.orderId },
            data: { status: 'CANCELLED', reservationExpiresAt: null },
          });
        }
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: 'CAPTURED',
            providerPaymentId: providerPayment.id,
            rawEvent: {
              ...safeEvent,
              reconciliationRequired: true,
              reconciliationReason: 'Payment captured after order cancellation or reservation expiry',
            },
          },
        });
        return { reconciliationRequired: true };
      }

      for (const item of payment.order.items) {
        if (!item.variantId) {
          throw new ConflictException('Paid order is missing its inventory variant and requires reconciliation');
        }
        const changed = await tx.$executeRaw`
          UPDATE "ProductVariant"
          SET "onHand" = "onHand" - ${item.quantity},
              "reserved" = "reserved" - ${item.quantity},
              "updatedAt" = NOW()
          WHERE "id" = ${item.variantId}::uuid
            AND "onHand" >= ${item.quantity}
            AND "reserved" >= ${item.quantity}
        `;
        if (changed !== 1) throw new ConflictException('Inventory reservation is inconsistent; payment requires reconciliation');
        await tx.inventoryEvent.create({
          data: {
            variantId: item.variantId,
            eventType: 'SALE_ONLINE',
            quantity: -item.quantity,
            reference: payment.order.orderNumber,
            note: 'Razorpay payment captured',
          },
        });
      }

      await tx.payment.update({
        where: { id: payment.id },
        data: { status: 'CAPTURED', providerPaymentId: providerPayment.id, rawEvent: safeEvent },
      });
      await tx.order.update({
        where: { id: payment.orderId },
        data: { status: 'CONFIRMED', reservationExpiresAt: null },
      });
      const cart = await tx.cart.findUnique({ where: { userId: payment.order.userId }, select: { id: true } });
      await this.activity.recordOrderEvents(tx, {
        eventType: CartActivityType.PURCHASE_COMPLETED,
        cartId: cart?.id ?? null,
        customerId: payment.order.userId,
        orderId: payment.orderId,
        lines: payment.order.items.map(item => ({
          lineId: item.id,
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
        })),
      });
      return { captured: true };
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (this.isPrismaErrorCode(error, 'P2034')) {
        const payment = await this.prisma.payment.findFirst({
          where: { provider: 'RAZORPAY', providerOrderId: providerPayment.order_id },
          select: { status: true, order: { select: { status: true } } },
        });
        if (payment?.status === 'CAPTURED') {
          const completedStatuses = ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'RETURNED'];
          return completedStatuses.includes(payment.order.status)
            ? { duplicate: true }
            : { duplicate: true, reconciliationRequired: true };
        }
      }
      throw error;
    }
  }

  private isUniqueViolation(error: unknown): boolean {
    return this.isPrismaErrorCode(error, 'P2002');
  }

  private readPositiveConfig(name: string, fallback: number, requireInteger = false): number {
    const configured = this.config.get<string>(name);
    if (configured === undefined || configured.trim() === '') return fallback;
    const value = Number(configured);
    if (!Number.isFinite(value) || value <= 0 || (requireInteger && !Number.isInteger(value))) {
      throw new Error(`${name} must be a positive ${requireInteger ? 'integer' : 'number'}`);
    }
    return value;
  }

  private isPrismaErrorCode(error: unknown, code: string): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
  }

  private async releaseReservedInventory(
    tx: Prisma.TransactionClient,
    items: Array<{ variantId: string | null; quantity: number }>,
  ) {
    for (const item of items) {
      if (!item.variantId) continue;
      const changed = await tx.productVariant.updateMany({
        where: { id: item.variantId, reserved: { gte: item.quantity } },
        data: { reserved: { decrement: item.quantity } },
      });
      if (changed.count !== 1) {
        throw new ConflictException('Inventory reservation is inconsistent; order requires reconciliation');
      }
    }
  }

  private async releaseReservation(orderId: string, reason: string) {
    await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
      if (!order || order.status === 'CONFIRMED' || order.status === 'CANCELLED') return;
      await this.releaseReservedInventory(tx, order.items);
      await tx.order.update({ where: { id: orderId }, data: { status: 'CANCELLED', reservationExpiresAt: null } });
      await tx.payment.updateMany({
        where: { orderId, status: { in: ['CREATED', 'AUTHORIZED'] } },
        data: { status: 'FAILED', rawEvent: { reason } },
      });
    });
  }

  async expireReservations(now = new Date()) {
    const candidates = await this.prisma.order.findMany({ where: { status: 'PAYMENT_PENDING', reservationExpiresAt: { lte: now } }, select: { id: true } });
    let expired = 0;
    for (const candidate of candidates) {
      try {
        const didExpire = await this.prisma.$transaction(async (tx) => {
          const order = await tx.order.findUnique({ where: { id: candidate.id }, include: { items: true, payments: true } });
          if (!order || order.status !== 'PAYMENT_PENDING' || !order.reservationExpiresAt || order.reservationExpiresAt > now) return false;
          if (order.payments.some((payment) => payment.status === 'CAPTURED')) return false;
          await this.releaseReservedInventory(tx, order.items);
          await tx.order.update({ where: { id: order.id }, data: { status: 'CANCELLED', reservationExpiresAt: null } });
          await tx.payment.updateMany({
            where: { orderId: order.id, status: { in: ['CREATED', 'AUTHORIZED'] } },
            data: { status: 'FAILED', rawEvent: { reason: 'RESERVATION_EXPIRED' } },
          });
          return true;
        }, { isolationLevel: 'Serializable' });
        if (didExpire) expired++;
      } catch (error) {
        this.logger.error(
          `Failed to expire reservation for order ${candidate.id}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
    return { expired };
  }

  async cancelOrder(userId: string, orderId: string) {
    return this.cancelOrderForActor(orderId, userId, 'CUSTOMER_CANCELLED', userId);
  }

  async cancelOrderByStaff(actorUserId: string, orderId: string) {
    return this.cancelOrderForActor(orderId, undefined, 'STAFF_CANCELLED', actorUserId);
  }

  private async cancelOrderForActor(orderId: string, ownerId: string | undefined, reason: string, actorUserId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId, ...(ownerId ? { userId: ownerId } : {}) }, include: { items: true, payments: true } });
      if (!order) throw new NotFoundException('Order not found');
      if (order.status === 'CANCELLED') return order;
      if (['PROCESSING', 'SHIPPED', 'DELIVERED', 'RETURNED'].includes(order.status)) throw new BadRequestException('This order can no longer be cancelled online. Contact customer support.');
      const captured = order.payments.some(payment => payment.status === 'CAPTURED');
      if (captured) throw new BadRequestException('This order has a captured online payment. Refund-enabled cancellation is not configured; contact support for reconciliation.');
      const isCodConfirmed = order.status === 'CONFIRMED' && order.payments.some(payment => payment.provider === 'COD');
      for (const item of order.items) {
        if (!item.variantId) continue;
        if (isCodConfirmed) {
          await tx.productVariant.update({ where: { id: item.variantId }, data: { onHand: { increment: item.quantity } } });
          await tx.inventoryEvent.create({ data: { variantId: item.variantId, eventType: 'SALE_CANCELLED_COD', quantity: item.quantity, reference: order.orderNumber, note: `COD order cancelled (${reason.toLowerCase()})`, actorUserId } });
        } else if (order.status === 'PAYMENT_PENDING') {
          await this.releaseReservedInventory(tx, [item]);
        }
      }
      await tx.payment.updateMany({
        where: { orderId: order.id, status: { in: ['CREATED', 'AUTHORIZED'] } },
        data: { status: 'FAILED', rawEvent: { reason } },
      });
      return tx.order.update({ where: { id: order.id }, data: { status: 'CANCELLED', reservationExpiresAt: null }, include: { items: true, payments: true } });
    }, { isolationLevel: 'Serializable' });
  }

  async listOrders(userId: string) {
    return this.prisma.order.findMany({ where: { userId }, include: { items: true, payments: { select: { provider: true, status: true, amount: true, currency: true } } }, orderBy: { createdAt: 'desc' } });
  }

  async getOrder(userId: string, id: string) {
    const order = await this.prisma.order.findFirst({ where: { id, userId }, include: { items: true, payments: { select: { provider: true, status: true, amount: true, currency: true } } } });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }
}
