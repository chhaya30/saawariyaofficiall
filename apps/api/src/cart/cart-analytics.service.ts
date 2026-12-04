import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type SummaryRow = {
  additions: number;
  removals: number;
  checkouts: number;
  purchases: number;
};

type ConversionRow = {
  checkouts: number;
  converted: number;
};

type DailyRow = {
  day: Date;
  additions: number;
  removals: number;
  checkouts: number;
  purchases: number;
};

type ProductRow = {
  productId: string;
  name: string;
  addEvents: number;
  unitsAdded: number;
  removeEvents: number;
  unitsRemoved: number;
  quantityUpdates: number;
};

@Injectable()
export class CartAnalyticsService {
  private readonly inactivityMinutes: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    const rawMinutes = config.get<string>('CART_ABANDONMENT_MINUTES');
    const inactivityMinutes = rawMinutes === undefined ? 30 : Number(rawMinutes);
    if (!Number.isSafeInteger(inactivityMinutes) || inactivityMinutes < 1 || inactivityMinutes > 10080) {
      throw new Error('CART_ABANDONMENT_MINUTES must be an integer between 1 and 10080');
    }
    this.inactivityMinutes = inactivityMinutes;
  }

  async getAnalytics(from?: string, to?: string) {
    const { start, end } = this.getDateRange(from, to);
    const startSql = start.toISOString().replace('T', ' ').replace('Z', '');
    const endSql = end.toISOString().replace('T', ' ').replace('Z', '');
    const productAggregation = Prisma.sql`
      SELECT
        product.id AS "productId",
        product.name AS name,
        COUNT(*) FILTER (WHERE event."eventType" = 'ADD_TO_CART'::"CartActivityType")::int AS "addEvents",
        COALESCE(SUM(event.quantity) FILTER (WHERE event."eventType" = 'ADD_TO_CART'::"CartActivityType"), 0)::int AS "unitsAdded",
        COUNT(*) FILTER (WHERE event."eventType" = 'REMOVE_FROM_CART'::"CartActivityType")::int AS "removeEvents",
        COALESCE(SUM(event.quantity) FILTER (WHERE event."eventType" = 'REMOVE_FROM_CART'::"CartActivityType"), 0)::int AS "unitsRemoved",
        COUNT(*) FILTER (WHERE event."eventType" = 'CART_QUANTITY_UPDATED'::"CartActivityType")::int AS "quantityUpdates"
      FROM "CartActivityEvent" event
      JOIN "Product" product ON product.id = event."productId"
      WHERE event."occurredAt" >= ${startSql}::timestamp AND event."occurredAt" < ${endSql}::timestamp
        AND event."eventType" IN (
          'ADD_TO_CART'::"CartActivityType",
          'REMOVE_FROM_CART'::"CartActivityType",
          'CART_QUANTITY_UPDATED'::"CartActivityType"
        )
      GROUP BY product.id, product.name
    `;
    const [summaryRows, conversionRows, dailyActivity, productActivity, topAddedProducts, topRemovedProducts, abandonedRows] = await Promise.all([
      this.prisma.$queryRaw<SummaryRow[]>(Prisma.sql`
        SELECT
          COUNT(*) FILTER (WHERE "eventType" = 'ADD_TO_CART'::"CartActivityType")::int AS additions,
          COUNT(*) FILTER (WHERE "eventType" = 'REMOVE_FROM_CART'::"CartActivityType")::int AS removals,
          COUNT(DISTINCT "orderId") FILTER (WHERE "eventType" = 'CHECKOUT_STARTED'::"CartActivityType")::int AS checkouts,
          COUNT(DISTINCT "orderId") FILTER (WHERE "eventType" = 'PURCHASE_COMPLETED'::"CartActivityType")::int AS purchases
        FROM "CartActivityEvent"
        WHERE "occurredAt" >= ${startSql}::timestamp AND "occurredAt" < ${endSql}::timestamp
      `),
      this.prisma.$queryRaw<ConversionRow[]>(Prisma.sql`
        WITH started AS (
          SELECT "orderId", MIN("occurredAt") AS "startedAt"
          FROM "CartActivityEvent"
          WHERE "eventType" = 'CHECKOUT_STARTED'::"CartActivityType"
            AND "orderId" IS NOT NULL
            AND "occurredAt" >= ${startSql}::timestamp AND "occurredAt" < ${endSql}::timestamp
          GROUP BY "orderId"
        )
        SELECT
          COUNT(*)::int AS checkouts,
          COUNT(*) FILTER (WHERE EXISTS (
            SELECT 1
            FROM "CartActivityEvent" purchase
            WHERE purchase."orderId" = started."orderId"
              AND purchase."eventType" = 'PURCHASE_COMPLETED'::"CartActivityType"
              AND purchase."occurredAt" >= started."startedAt"
              AND purchase."occurredAt" < ${endSql}::timestamp
          ))::int AS converted
        FROM started
      `),
      this.prisma.$queryRaw<DailyRow[]>(Prisma.sql`
        SELECT
          date_trunc('day', "occurredAt")::date AS day,
          COUNT(*) FILTER (WHERE "eventType" = 'ADD_TO_CART'::"CartActivityType")::int AS additions,
          COUNT(*) FILTER (WHERE "eventType" = 'REMOVE_FROM_CART'::"CartActivityType")::int AS removals,
          COUNT(DISTINCT "orderId") FILTER (WHERE "eventType" = 'CHECKOUT_STARTED'::"CartActivityType")::int AS checkouts,
          COUNT(DISTINCT "orderId") FILTER (WHERE "eventType" = 'PURCHASE_COMPLETED'::"CartActivityType")::int AS purchases
        FROM "CartActivityEvent"
        WHERE "occurredAt" >= ${startSql}::timestamp AND "occurredAt" < ${endSql}::timestamp
        GROUP BY 1
        ORDER BY 1
      `),
      this.prisma.$queryRaw<ProductRow[]>(Prisma.sql`
        SELECT * FROM (${productAggregation}) aggregated
        ORDER BY ("unitsAdded" + "unitsRemoved") DESC, "addEvents" DESC, name
      `),
      this.prisma.$queryRaw<ProductRow[]>(Prisma.sql`
        SELECT * FROM (${productAggregation}) aggregated
        ORDER BY "unitsAdded" DESC, "addEvents" DESC, name
        LIMIT 10
      `),
      this.prisma.$queryRaw<ProductRow[]>(Prisma.sql`
        SELECT * FROM (${productAggregation}) aggregated
        ORDER BY "unitsRemoved" DESC, "removeEvents" DESC, name
        LIMIT 10
      `),
      this.prisma.$queryRaw<Array<{ count: number }>>(Prisma.sql`
        WITH auth_candidates AS (
          SELECT
            cart.id AS "cartId",
            NULL::uuid AS "anonymousCartId",
            cart."userId" AS "customerId",
            COALESCE(latest."occurredAt", MAX(item."updatedAt")) AS "lastActivityAt",
            SUM(item.quantity)::int AS "itemCount",
            latest."eventType" AS "eventType"
          FROM "Cart" cart
          JOIN "CartItem" item ON item."cartId" = cart.id
          LEFT JOIN LATERAL (
            SELECT event."eventType", event."occurredAt"
            FROM "CartActivityEvent" event
            WHERE event."cartId" = cart.id
            ORDER BY event."occurredAt" DESC, event."createdAt" DESC, event.id DESC
            LIMIT 1
          ) latest ON TRUE
          GROUP BY cart.id, cart."userId", latest."eventType", latest."occurredAt"
          HAVING SUM(item.quantity) > 0
        ),
        guest_ranked AS (
          SELECT
            event."anonymousCartId",
            event."occurredAt" AS "lastActivityAt",
            event."itemCount",
            event."eventType",
            ROW_NUMBER() OVER (
              PARTITION BY event."anonymousCartId"
              ORDER BY event."occurredAt" DESC, event."createdAt" DESC, event.id DESC
            ) AS position
          FROM "CartActivityEvent" event
          WHERE event."anonymousCartId" IS NOT NULL AND event."cartId" IS NULL
            AND event."eventType" IN (
              'ADD_TO_CART'::"CartActivityType",
              'REMOVE_FROM_CART'::"CartActivityType",
              'CART_QUANTITY_UPDATED'::"CartActivityType"
            )
        ),
        candidates AS (
          SELECT * FROM auth_candidates
          UNION ALL
          SELECT
            NULL::uuid AS "cartId",
            "anonymousCartId",
            NULL::uuid AS "customerId",
            "lastActivityAt",
            "itemCount",
            "eventType"
          FROM guest_ranked
          WHERE position = 1 AND "itemCount" > 0
        )
        SELECT COUNT(*)::int AS count
        FROM candidates candidate
        WHERE candidate."itemCount" > 0
          AND (candidate."eventType" IS NULL OR candidate."eventType" <> 'PURCHASE_COMPLETED'::"CartActivityType")
          AND candidate."lastActivityAt" + make_interval(mins => ${this.inactivityMinutes}::int) >= ${startSql}::timestamp
          AND candidate."lastActivityAt" + make_interval(mins => ${this.inactivityMinutes}::int) < ${endSql}::timestamp
          AND candidate."lastActivityAt" + make_interval(mins => ${this.inactivityMinutes}::int) <= (NOW() AT TIME ZONE 'UTC')
          AND (
            candidate."customerId" IS NULL
            OR NOT EXISTS (
              SELECT 1 FROM "Order" active_order
              WHERE active_order."userId" = candidate."customerId"
                AND active_order.status = 'PAYMENT_PENDING'::"OrderStatus"
                AND active_order."reservationExpiresAt" > (NOW() AT TIME ZONE 'UTC')
            )
          )
          AND (
            candidate."customerId" IS NULL
            OR NOT EXISTS (
              SELECT 1 FROM "Order" completed_order
              WHERE completed_order."userId" = candidate."customerId"
                AND completed_order.status IN (
                  'CONFIRMED'::"OrderStatus",
                  'PROCESSING'::"OrderStatus",
                  'SHIPPED'::"OrderStatus",
                  'DELIVERED'::"OrderStatus"
                )
                AND completed_order."createdAt" >= candidate."lastActivityAt"
            )
          )
      `),
    ]);

    const summary = summaryRows[0] ?? { additions: 0, removals: 0, checkouts: 0, purchases: 0 };
    const conversion = conversionRows[0] ?? { checkouts: 0, converted: 0 };
    const normalizeProduct = (row: ProductRow) => ({
      ...row,
      addEvents: Number(row.addEvents),
      unitsAdded: Number(row.unitsAdded),
      removeEvents: Number(row.removeEvents),
      unitsRemoved: Number(row.unitsRemoved),
      quantityUpdates: Number(row.quantityUpdates),
    });
    const products = productActivity.map(normalizeProduct);

    return {
      from: start.toISOString(),
      to: end.toISOString(),
      inactivityMinutes: this.inactivityMinutes,
      summary: {
        totalCartAdditions: Number(summary.additions),
        totalCartRemovals: Number(summary.removals),
        totalCheckoutInitiations: Number(summary.checkouts),
        completedPurchases: Number(summary.purchases),
        abandonedCarts: Number(abandonedRows[0]?.count ?? 0),
        cartToPurchaseConversionRate: conversion.checkouts
          ? Number(((conversion.converted / conversion.checkouts) * 100).toFixed(2))
          : 0,
      },
      dailyActivity: dailyActivity.map(row => ({
        day: row.day.toISOString().slice(0, 10),
        additions: Number(row.additions),
        removals: Number(row.removals),
        checkouts: Number(row.checkouts),
        purchases: Number(row.purchases),
      })),
      topAddedProducts: topAddedProducts.map(normalizeProduct).filter(product => product.unitsAdded > 0),
      topRemovedProducts: topRemovedProducts.map(normalizeProduct).filter(product => product.unitsRemoved > 0),
      productActivity: products,
    };
  }

  private getDateRange(from?: string, to?: string) {
    const now = new Date();
    const parse = (value: string, isEnd: boolean) => {
      const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
      const date = new Date(dateOnly ? `${value}T00:00:00.000Z` : value);
      if (Number.isNaN(date.getTime())) throw new BadRequestException('from and to must be valid ISO dates');
      if (isEnd) {
        if (dateOnly) date.setUTCDate(date.getUTCDate() + 1);
        else date.setTime(date.getTime() + 1);
      }
      return date;
    };
    const end = to ? parse(to, true) : now;
    const start = from
      ? parse(from, false)
      : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    if (start >= end) throw new BadRequestException('from must be earlier than to');
    return { start, end };
  }
}
