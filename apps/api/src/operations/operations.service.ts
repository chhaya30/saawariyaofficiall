import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { OperationsGateway } from './operations.gateway';

const KOLKATA_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

function startOfDayInKolkata(now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(value => value.type === type)?.value);
  return new Date(Date.UTC(part('year'), part('month') - 1, part('day')) - KOLKATA_OFFSET_MS);
}

@Injectable()
export class OperationsService {
  constructor(private readonly prisma: PrismaService, private readonly gateway: OperationsGateway) {}

  async inventory() {
    const variants = await this.prisma.productVariant.findMany({
      where: { product: { status: { not: 'ARCHIVED' } } },
      include: { product: { select: { id: true, name: true, slug: true, status: true, media: { orderBy: { sortOrder: 'asc' }, take: 1 } } } },
      orderBy: [{ onHand: 'asc' }, { updatedAt: 'desc' }],
    });
    return variants.map(v => ({
      ...v,
      available: Math.max(0, v.onHand - v.reserved),
      lowStock: v.isActive && v.product.status === 'ACTIVE' && v.onHand - v.reserved <= 5,
      outOfStock: v.isActive && v.product.status === 'ACTIVE' && v.onHand - v.reserved <= 0,
    }));
  }

  async adjustInventory(actorUserId: string, variantId: string, delta: number, note?: string) {
    if (!Number.isInteger(delta) || delta === 0) throw new BadRequestException('delta must be a non-zero integer');
    const result = await this.prisma.$transaction(async tx => {
      const variant = await tx.productVariant.findUnique({ where: { id: variantId }, include: { product: true } });
      if (!variant) throw new NotFoundException('Variant not found');
      const nextOnHand = variant.onHand + delta;
      if (nextOnHand < variant.reserved || nextOnHand < 0) throw new BadRequestException('Adjustment cannot reduce stock below reserved quantity');
      const updated = await tx.productVariant.updateMany({
        where: { id: variantId, onHand: variant.onHand, reserved: variant.reserved },
        data: { onHand: nextOnHand },
      });
      if (updated.count !== 1) throw new BadRequestException('Inventory changed during adjustment; please retry');
      await tx.inventoryEvent.create({ data: { variantId, eventType: 'MANUAL_ADJUSTMENT', quantity: delta, note: note?.slice(0, 500), actorUserId } });
      return { variantId, productId: variant.productId, productName: variant.product.name, onHand: nextOnHand, reserved: variant.reserved, available: nextOnHand - variant.reserved };
    });
    this.gateway.emitInventoryUpdate({ ...result, reason: 'manual-adjustment', occurredAt: new Date().toISOString() });
    return result;
  }

  async createStoreSale(actorUserId: string, variantId: string, quantity: number, note?: string) {
    const result = await this.prisma.$transaction(async tx => {
      const variant = await tx.productVariant.findUnique({ where: { id: variantId }, include: { product: true } });
      if (!variant || !variant.isActive || variant.product.status !== 'ACTIVE') throw new NotFoundException('Active product variant not found');
      const available = variant.onHand - variant.reserved;
      if (quantity < 1 || !Number.isInteger(quantity)) throw new BadRequestException('quantity must be a positive integer');
      if (available < quantity) throw new BadRequestException(`Insufficient available stock. Available: ${Math.max(0, available)}`);
      const updated = await tx.productVariant.updateMany({
        where: { id: variantId, onHand: variant.onHand, reserved: variant.reserved },
        data: { onHand: variant.onHand - quantity },
      });
      if (updated.count !== 1) throw new BadRequestException('Inventory changed during sale; please retry');
      const unitPrice = variant.price ?? variant.product.basePrice;
      const total = unitPrice.mul(quantity);
      const sale = await tx.storeSale.create({ data: { receiptNo: `SW-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`, variantId, quantity, unitPrice, total, actorUserId, note: note?.slice(0, 500) }, include: { variant: { include: { product: true } } } });
      await tx.inventoryEvent.create({ data: { variantId, eventType: 'STORE_SALE', quantity: -quantity, reference: sale.receiptNo, note: note?.slice(0, 500), actorUserId } });
      return { id: sale.id, receiptNo: sale.receiptNo, variantId, productName: sale.variant.product.name, sku: sale.variant.sku, quantity, unitPrice, total, onHand: variant.onHand - quantity, available: available - quantity, createdAt: sale.createdAt };
    });
    this.gateway.emitInventoryUpdate({ ...result, reason: 'store-sale', occurredAt: new Date().toISOString() });
    this.gateway.emitStoreSale(result);
    return result;
  }

  async dashboard(now = new Date()) {
    // Opportunistic cleanup; production should also invoke this from a scheduled worker.
    const [variants, recentSales, recentEvents, salesAgg] = await Promise.all([
      this.prisma.productVariant.findMany({ where: { isActive: true, product: { status: 'ACTIVE' } }, select: { onHand: true, reserved: true } }),
      this.prisma.storeSale.findMany({ take: 8, orderBy: { createdAt: 'desc' }, include: { variant: { include: { product: { select: { name: true } } } } } }),
      this.prisma.inventoryEvent.findMany({ take: 8, orderBy: { createdAt: 'desc' }, include: { variant: { include: { product: { select: { name: true } } } } } }),
      this.prisma.storeSale.aggregate({ _sum: { total: true, quantity: true }, _count: { id: true }, where: { createdAt: { gte: startOfDayInKolkata(now) } } }),
    ]);
    const lowStockCount = variants.filter(v => v.onHand - v.reserved <= 5).length;
    return { inventory: { variantCount: variants.length, onHand: variants.reduce((s, v) => s + v.onHand, 0), reserved: variants.reduce((s, v) => s + v.reserved, 0), available: variants.reduce((s, v) => s + v.onHand - v.reserved, 0), lowStockCount }, todayStoreSales: { receipts: salesAgg._count.id, units: salesAgg._sum.quantity ?? 0, revenue: salesAgg._sum.total ?? 0 }, recentSales, recentInventoryEvents: recentEvents };
  }
}
