import { BadRequestException, Injectable } from '@nestjs/common';
import { CartActivityType, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import {
  GuestCartActivityEventDto,
  GuestCartItemDto,
} from './dto/cart-activity.dto';
import { PrismaService } from '../prisma/prisma.service';

type CartActivityInput = {
  eventType: CartActivityType;
  cartId?: string | null;
  anonymousCartId?: string | null;
  customerId?: string | null;
  productId?: string | null;
  variantId?: string | null;
  orderId?: string | null;
  quantity?: number | null;
  previousQuantity?: number | null;
  itemCount: number;
  occurredAt?: Date;
  eventKey?: string;
};

type OrderActivityLine = {
  productId: string;
  variantId: string | null;
  quantity: number;
  lineId?: string;
};

const guestEventTypes: Record<GuestCartActivityEventDto['eventType'], CartActivityType> = {
  ADD_TO_CART: CartActivityType.ADD_TO_CART,
  REMOVE_FROM_CART: CartActivityType.REMOVE_FROM_CART,
  CART_QUANTITY_UPDATED: CartActivityType.CART_QUANTITY_UPDATED,
};

@Injectable()
export class CartActivityService {
  constructor(private readonly prisma: PrismaService) {}

  record(tx: Prisma.TransactionClient, input: CartActivityInput) {
    return tx.cartActivityEvent.create({
      data: {
        eventKey: input.eventKey ?? randomUUID(),
        eventType: input.eventType,
        cartId: input.cartId ?? null,
        anonymousCartId: input.anonymousCartId ?? null,
        customerId: input.customerId ?? null,
        productId: input.productId ?? null,
        variantId: input.variantId ?? null,
        orderId: input.orderId ?? null,
        quantity: input.quantity ?? null,
        previousQuantity: input.previousQuantity ?? null,
        itemCount: input.itemCount,
        occurredAt: input.occurredAt ?? new Date(),
      },
    });
  }

  lockGuestCart(tx: Prisma.TransactionClient, anonymousCartId: string) {
    return tx.$queryRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${anonymousCartId})::bigint) IS NULL`,
    );
  }

  recordOrderEvents(
    tx: Prisma.TransactionClient,
    input: {
      eventType: typeof CartActivityType.CHECKOUT_STARTED | typeof CartActivityType.PURCHASE_COMPLETED;
      cartId: string | null;
      customerId: string;
      orderId: string;
      lines: OrderActivityLine[];
      occurredAt?: Date;
    },
  ) {
    if (input.lines.length === 0) return Promise.resolve({ count: 0 });
    const itemCount = input.lines.reduce((total, item) => total + item.quantity, 0);

    return tx.cartActivityEvent.createMany({
      data: input.lines.map(line => ({
        eventKey: `${input.eventType.toLowerCase()}:${input.orderId}:${line.lineId ?? line.variantId ?? line.productId}`,
        eventType: input.eventType,
        cartId: input.cartId,
        customerId: input.customerId,
        productId: line.productId,
        variantId: line.variantId,
        orderId: input.orderId,
        quantity: line.quantity,
        itemCount,
        occurredAt: input.occurredAt ?? new Date(),
      })),
      skipDuplicates: true,
    });
  }

  async recordGuestEvents(events: GuestCartActivityEventDto[]) {
    const now = Date.now();
    for (const event of events) {
      if (new Date(event.occurredAt).getTime() > now + 5 * 60 * 1000) {
        throw new BadRequestException('Activity timestamps cannot be in the future');
      }
      if (event.variantId && !event.productId) {
        throw new BadRequestException('variantId requires productId');
      }
    }

    const productIds = [...new Set(events.flatMap(event => event.productId ? [event.productId] : []))];
    const variantIds = [...new Set(events.flatMap(event => event.variantId ? [event.variantId] : []))];
    const anonymousCartIds = [...new Set(events.map(event => event.anonymousCartId))];
    const receivedAt = new Date();

    return this.prisma.$transaction(async tx => {
      for (const anonymousCartId of anonymousCartIds.sort()) {
        await this.lockGuestCart(tx, anonymousCartId);
      }

      const [products, variants, mergeEvents] = await Promise.all([
        productIds.length
          ? tx.product.findMany({ where: { id: { in: productIds } }, select: { id: true } })
          : Promise.resolve([]),
        variantIds.length
          ? tx.productVariant.findMany({ where: { id: { in: variantIds } }, select: { id: true, productId: true } })
          : Promise.resolve([]),
        tx.cartActivityEvent.findMany({
          where: {
            eventKey: { in: anonymousCartIds.map(id => `merge:${id}`) },
            eventType: CartActivityType.CART_MERGED,
          },
          select: { eventKey: true, cartId: true, customerId: true },
        }),
      ]);

      const productSet = new Set(products.map(product => product.id));
      const variantsById = new Map(variants.map(variant => [variant.id, variant]));
      const mergeByAnonymousId = new Map(
        mergeEvents.map(event => [event.eventKey.slice('merge:'.length), event]),
      );
      const data: Prisma.CartActivityEventCreateManyInput[] = events.map((event, index) => {
        const variant = event.variantId ? variantsById.get(event.variantId) : undefined;
        if (variant && variant.productId !== event.productId) {
          throw new BadRequestException('variantId does not belong to productId');
        }

        const merge = mergeByAnonymousId.get(event.anonymousCartId);
        return {
          eventKey: event.eventKey,
          eventType: guestEventTypes[event.eventType],
          cartId: merge?.cartId ?? null,
          anonymousCartId: merge ? null : event.anonymousCartId,
          customerId: merge?.customerId ?? null,
          productId: event.productId && productSet.has(event.productId) ? event.productId : null,
          variantId: variant && productSet.has(variant.productId) ? variant.id : null,
          quantity: event.quantity ?? null,
          previousQuantity: event.previousQuantity ?? null,
          itemCount: event.itemCount,
          occurredAt: new Date(receivedAt.getTime() + index),
        };
      });

      const result = await tx.cartActivityEvent.createMany({
        data,
        skipDuplicates: true,
      });
      return { recorded: result.count };
    });
  }

  async mergeGuestCart(
    tx: Prisma.TransactionClient,
    input: {
      anonymousCartId: string;
      customerId: string;
      cartId: string;
      items: GuestCartItemDto[];
      itemCount: number;
    },
  ) {
    const eventKey = `merge:${input.anonymousCartId}`;
    const existing = await tx.cartActivityEvent.findUnique({ where: { eventKey } });
    if (existing) {
      if (existing.eventType !== CartActivityType.CART_MERGED || existing.customerId !== input.customerId) {
        throw new BadRequestException('This guest cart has already been linked to another account');
      }
      return { merged: false };
    }

    await tx.cartActivityEvent.updateMany({
      where: { anonymousCartId: input.anonymousCartId, cartId: null },
      data: { anonymousCartId: null, cartId: input.cartId, customerId: input.customerId },
    });

    await this.record(tx, {
      eventKey,
      eventType: CartActivityType.CART_MERGED,
      anonymousCartId: input.anonymousCartId,
      cartId: input.cartId,
      customerId: input.customerId,
      itemCount: input.itemCount,
      quantity: input.items.reduce((total, item) => total + item.quantity, 0),
    });
    return { merged: true };
  }
}
