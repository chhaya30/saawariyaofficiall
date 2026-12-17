import { BadGatewayException, BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, Prisma, ProductStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';
import { CreateProductMediaDto, UpdateProductMediaDto } from './dto/media.dto';
import { CreateProductDto, UpdateProductDto } from './dto/product.dto';
import { CreateVariantDto, UpdateVariantDto } from './dto/variant.dto';
import { PRODUCT_IMAGE_STORAGE } from './product-image-storage';
import type { ProductImageStorage, UploadedImageFile } from './product-image-storage';

type PageQuery = { page?: string; pageSize?: string; search?: string };
const productStatuses: ProductStatus[] = ['DRAFT', 'ACTIVE', 'ARCHIVED'];
const liveOrderStatuses: OrderStatus[] = ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'];

function pagination(query: PageQuery) {
  const parse = (value: string | undefined, field: string, fallback: number, max: number) => {
    if (value === undefined) return fallback;
    if (!/^\d+$/.test(value)) throw new BadRequestException(`${field} must be a positive integer`);
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > max) {
      throw new BadRequestException(`${field} must be between 1 and ${max}`);
    }
    return parsed;
  };
  if (query.search && query.search.trim().length > 200) throw new BadRequestException('Search text cannot exceed 200 characters');
  const page = parse(query.page, 'page', 1, 100000);
  const pageSize = parse(query.pageSize, 'pageSize', 25, 100);
  return { page, pageSize, skip: (page - 1) * pageSize };
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PRODUCT_IMAGE_STORAGE) private readonly storage: ProductImageStorage,
  ) {}

  async listProducts(query: PageQuery & { status?: string; categoryId?: string }) {
    const { page, pageSize, skip } = pagination(query);
    if (query.status && !productStatuses.includes(query.status as ProductStatus)) {
      throw new BadRequestException('Invalid product status filter');
    }
    if (query.categoryId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(query.categoryId)) {
      throw new BadRequestException('Invalid category ID filter');
    }
    const where: Prisma.ProductWhereInput = {
      ...(query.status ? { status: query.status as ProductStatus } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.search?.trim() ? { OR: [
        { name: { contains: query.search.trim(), mode: 'insensitive' } },
        { slug: { contains: query.search.trim(), mode: 'insensitive' } },
      ] } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where, skip, take: pageSize, orderBy: { updatedAt: 'desc' },
        include: { category: true, media: { orderBy: { sortOrder: 'asc' } }, variants: { orderBy: { createdAt: 'asc' } } },
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  listCategories() {
    return this.prisma.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { products: true } } },
    });
  }

  async createCategory(dto: CreateCategoryDto) {
    try {
      return await this.prisma.category.create({
        data: { ...dto, name: dto.name.trim(), slug: dto.slug.trim().toLowerCase() },
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('Category slug already exists');
      throw error;
    }
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    if (!await this.prisma.category.findUnique({ where: { id } })) throw new NotFoundException('Category not found');
    try {
      return await this.prisma.category.update({
        where: { id },
        data: { ...dto, name: dto.name?.trim(), slug: dto.slug?.trim().toLowerCase() },
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('Category slug already exists');
      throw error;
    }
  }

  async reorderCategories(ids: string[]) {
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Category IDs must be unique');
    const categories = await this.prisma.category.findMany({ where: { id: { in: ids } }, select: { id: true } });
    if (categories.length !== ids.length) throw new NotFoundException('One or more categories were not found');
    await this.prisma.$transaction(ids.map((id, sortOrder) =>
      this.prisma.category.update({ where: { id }, data: { sortOrder } }),
    ));
    return this.listCategories();
  }

  async createProduct(dto: CreateProductDto, actorUserId: string) {
    if (dto.status === 'ACTIVE' && !dto.variants?.length) {
      throw new BadRequestException('An active product must have at least one variant.');
    }
    this.validateSalePrice(dto.basePrice, dto.compareAtPrice);
    await this.assertCategoryAvailable(dto.categoryId, dto.status === 'ACTIVE');
    try {
      return await this.prisma.$transaction(async tx => {
        const product = await tx.product.create({
          data: {
            name: dto.name.trim(), slug: dto.slug.trim().toLowerCase(), description: dto.description,
            shortDescription: dto.shortDescription, basePrice: dto.basePrice, compareAtPrice: dto.compareAtPrice,
            categoryId: dto.categoryId, tags: dto.tags ?? [], isFeatured: dto.isFeatured ?? false,
            status: dto.status ?? 'DRAFT',
            media: dto.imageUrl ? { create: [{ url: dto.imageUrl, alt: dto.name, sortOrder: 0 }] } : undefined,
            variants: dto.variants?.length ? {
              create: dto.variants.map(v => ({
                sku: v.sku.trim(), size: v.size, color: v.color, price: v.price, onHand: v.onHand ?? 0,
              })),
            } : undefined,
          },
          include: { variants: true, category: true, media: { orderBy: { sortOrder: 'asc' } } },
        });
        const openingEvents = product.variants.filter(variant => variant.onHand > 0).map(variant => ({
          variantId: variant.id, eventType: 'INITIAL_STOCK', quantity: variant.onHand,
          note: 'Opening stock entered during product creation', actorUserId,
        }));
        if (openingEvents.length) await tx.inventoryEvent.createMany({ data: openingEvents });
        return product;
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('Product slug or SKU already exists');
      throw error;
    }
  }

  async updateProduct(id: string, dto: UpdateProductDto) {
    const product = await this.prisma.product.findUnique({
      where: { id }, select: { id: true, categoryId: true, status: true, basePrice: true, compareAtPrice: true },
    });
    if (!product) throw new NotFoundException('Product not found');
    const nextBasePrice = dto.basePrice ?? Number(product.basePrice);
    const nextComparePrice = dto.compareAtPrice === undefined
      ? product.compareAtPrice == null ? null : Number(product.compareAtPrice)
      : dto.compareAtPrice;
    this.validateSalePrice(nextBasePrice, nextComparePrice);
    const nextCategoryId = dto.categoryId === undefined ? product.categoryId : dto.categoryId;
    await this.assertCategoryAvailable(nextCategoryId, (dto.status ?? product.status) === 'ACTIVE');
    if (dto.status === 'ACTIVE' && await this.prisma.productVariant.count({ where: { productId: id, isActive: true } }) === 0) {
      throw new BadRequestException('Add at least one active variant before publishing this product.');
    }
    try {
      const { imageUrl, ...fields } = dto;
      return await this.prisma.$transaction(async tx => {
        const updated = await tx.product.update({
          where: { id },
          data: { ...fields, slug: fields.slug?.trim().toLowerCase(), name: fields.name?.trim() },
          include: { variants: true, category: true, media: { orderBy: { sortOrder: 'asc' } } },
        });
        if (imageUrl) {
          await tx.productMedia.create({ data: { productId: id, url: imageUrl, alt: fields.name ?? updated.name, sortOrder: 0 } });
        }
        return updated;
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('Product slug already exists');
      throw error;
    }
  }

  async archiveProduct(id: string) {
    if (!await this.prisma.product.findUnique({ where: { id }, select: { id: true } })) {
      throw new NotFoundException('Product not found');
    }
    return this.prisma.product.update({ where: { id }, data: { status: 'ARCHIVED' } });
  }

  async createVariant(productId: string, dto: CreateVariantDto, actorUserId: string) {
    if (!await this.prisma.product.findUnique({ where: { id: productId }, select: { id: true } })) {
      throw new NotFoundException('Product not found');
    }
    try {
      return await this.prisma.$transaction(async tx => {
        const variant = await tx.productVariant.create({
          data: {
            productId, sku: dto.sku.trim(), size: dto.size, color: dto.color,
            price: dto.price, onHand: dto.onHand ?? 0,
          },
        });
        if (variant.onHand > 0) {
          await tx.inventoryEvent.create({
            data: {
              variantId: variant.id, eventType: 'INITIAL_STOCK', quantity: variant.onHand,
              note: 'Opening stock entered during variant creation', actorUserId,
            },
          });
        }
        return variant;
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('Variant SKU already exists');
      throw error;
    }
  }

  async updateVariant(productId: string, id: string, dto: UpdateVariantDto) {
    try {
      return await this.prisma.$transaction(async tx => {
        const variant = await tx.productVariant.findFirst({
          where: { id, productId },
          select: { id: true, isActive: true, reserved: true, product: { select: { status: true } } },
        });
        if (!variant) throw new NotFoundException('Variant not found');
        if (dto.isActive === false) await this.assertVariantCanBeDeactivated(tx, productId, variant);
        return tx.productVariant.update({ where: { id }, data: { ...dto, sku: dto.sku?.trim() } });
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('Variant SKU already exists');
      if (this.isTransactionConflict(error)) throw new ConflictException('Variant changed; refresh and try again');
      throw error;
    }
  }

  async archiveVariant(productId: string, id: string) {
    try {
      return await this.prisma.$transaction(async tx => {
        const variant = await tx.productVariant.findFirst({
          where: { id, productId },
          select: { id: true, isActive: true, reserved: true, product: { select: { status: true } } },
        });
        if (!variant) throw new NotFoundException('Variant not found');
        await this.assertVariantCanBeDeactivated(tx, productId, variant);
        return tx.productVariant.update({ where: { id }, data: { isActive: false } });
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (this.isTransactionConflict(error)) throw new ConflictException('Variant changed; refresh and try again');
      throw error;
    }
  }

  async addProductMedia(productId: string, dto: CreateProductMediaDto) {
    if (!await this.prisma.product.findUnique({ where: { id: productId }, select: { id: true } })) {
      throw new NotFoundException('Product not found');
    }
    const currentCount = await this.prisma.productMedia.count({ where: { productId } });
    if (currentCount >= 20) throw new BadRequestException('A product can have at most 20 images');
    const sortOrder = dto.sortOrder ?? currentCount;
    return this.prisma.$transaction(async tx => {
      if (sortOrder === 0) {
        await tx.productMedia.updateMany({ where: { productId }, data: { sortOrder: { increment: 1 } } });
      }
      return tx.productMedia.create({ data: { productId, url: dto.url, alt: dto.alt, sortOrder } });
    });
  }

  async updateProductMedia(productId: string, id: string, dto: UpdateProductMediaDto) {
    const media = await this.prisma.productMedia.findFirst({ where: { id, productId }, select: { id: true, url: true } });
    if (!media) throw new NotFoundException('Product image not found');
    const updated = await this.prisma.$transaction(async tx => {
      if (dto.sortOrder === 0) {
        await tx.productMedia.updateMany({ where: { productId, id: { not: id } }, data: { sortOrder: { increment: 1 } } });
      }
      return tx.productMedia.update({ where: { id }, data: dto });
    });
    if (dto.url && dto.url !== media.url) await this.deleteStorageImageIfUnreferenced(productId, media.url);
    return updated;
  }

  async uploadProductMedia(productId: string, file: UploadedImageFile) {
    if (!await this.prisma.product.findUnique({ where: { id: productId }, select: { id: true, name: true } })) {
      throw new NotFoundException('Product not found');
    }
    this.storage.validateImage(file);
    if (await this.prisma.productMedia.count({ where: { productId } }) >= 20) {
      throw new BadRequestException('A product can have at most 20 images');
    }

    const stored = await this.storage.uploadProductImage(productId, file);
    try {
      return await this.prisma.$transaction(async tx => {
        const currentCount = await tx.productMedia.count({ where: { productId } });
        if (currentCount >= 20) throw new BadRequestException('A product can have at most 20 images');
        return tx.productMedia.create({
          data: { productId, url: stored.url, alt: file.originalname.slice(0, 300), sortOrder: currentCount },
        });
      });
    } catch (error) {
      try {
        await this.storage.deleteProductImage(stored.path, productId);
      } catch {
        throw new BadGatewayException('The upload could not be linked to the product; storage cleanup needs administrator attention');
      }
      throw error;
    }
  }

  async reorderProductMedia(productId: string, ids: string[]) {
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Image IDs must be unique');
    return this.prisma.$transaction(async tx => {
      if (!await tx.product.findUnique({ where: { id: productId }, select: { id: true } })) {
        throw new NotFoundException('Product not found');
      }
      const current = await tx.productMedia.findMany({ where: { productId }, select: { id: true } });
      if (current.length !== ids.length || current.some(media => !ids.includes(media.id))) {
        throw new BadRequestException('Image order must include every image for this product exactly once');
      }
      for (const [index, id] of ids.entries()) {
        await tx.productMedia.update({ where: { id }, data: { sortOrder: current.length + index + 1 } });
      }
      for (const [index, id] of ids.entries()) {
        await tx.productMedia.update({ where: { id }, data: { sortOrder: index } });
      }
      return tx.productMedia.findMany({ where: { productId }, orderBy: { sortOrder: 'asc' } });
    });
  }

  async removeProductMedia(productId: string, id: string) {
    const media = await this.prisma.productMedia.findFirst({ where: { id, productId }, select: { id: true, url: true } });
    if (!media) throw new NotFoundException('Product image not found');
    const ownedPath = this.storage.getOwnedProductImagePath(media.url, productId);
    await this.prisma.productMedia.delete({ where: { id } });
    await this.deleteStorageImageIfUnreferenced(productId, media.url, ownedPath);
    return { deleted: true };
  }

  private async deleteStorageImageIfUnreferenced(
    productId: string,
    imageUrl: string,
    path = this.storage.getOwnedProductImagePath(imageUrl, productId),
  ) {
    if (!path || await this.prisma.productMedia.count({ where: { url: imageUrl } }) > 0) return;
    await this.storage.deleteProductImage(path, productId);
  }

  async listOrders(query: PageQuery & { status?: string; from?: string; to?: string }) {
    const { page, pageSize, skip } = pagination(query);
    const status = query.status?.trim();
    if (status && !Object.values(OrderStatus).includes(status as OrderStatus)) {
      throw new BadRequestException('Invalid order status filter');
    }
    const createdAt: Prisma.DateTimeFilter = {};
    if (query.from) {
      createdAt.gte = new Date(query.from);
      if (!Number.isFinite(createdAt.gte.getTime())) throw new BadRequestException('Invalid from date');
    }
    if (query.to) {
      const end = new Date(query.to);
      if (!Number.isFinite(end.getTime())) throw new BadRequestException('Invalid to date');
      if (/^\d{4}-\d{2}-\d{2}$/.test(query.to)) end.setUTCHours(23, 59, 59, 999);
      createdAt.lte = end;
    }
    if (createdAt.gte && createdAt.lte && createdAt.gte > createdAt.lte) {
      throw new BadRequestException('From date must not be after to date');
    }
    const where: Prisma.OrderWhereInput = {
      ...(status ? { status: status as OrderStatus } : {}),
      ...(query.from || query.to ? { createdAt } : {}),
      ...(query.search?.trim() ? {
        OR: [
          { orderNumber: { contains: query.search.trim(), mode: 'insensitive' } },
          { user: { name: { contains: query.search.trim(), mode: 'insensitive' } } },
          { user: { email: { contains: query.search.trim(), mode: 'insensitive' } } },
        ],
      } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where, skip, take: pageSize, orderBy: { createdAt: 'desc' },
        select: {
          id: true, orderNumber: true, status: true, grandTotal: true, currency: true, createdAt: true,
          user: { select: { id: true, name: true, email: true, phone: true } },
          items: { select: { productName: true, quantity: true, lineTotal: true } },
          payments: { select: { provider: true, status: true, amount: true, currency: true } },
        },
      }),
      this.prisma.order.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async listPaymentsNeedingReconciliation() {
    const payments = await this.prisma.payment.findMany({
      where: {
        status: 'CAPTURED',
        OR: [
          { rawEvent: { path: ['reconciliationRequired'], equals: true } },
          { order: { is: { status: 'CANCELLED' } } },
        ],
      },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        provider: true,
        providerPaymentId: true,
        amount: true,
        currency: true,
        rawEvent: true,
        updatedAt: true,
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            grandTotal: true,
            currency: true,
            user: { select: { name: true, email: true } },
          },
        },
      },
    });
    return payments.map(payment => {
      const event = payment.rawEvent;
      const wasFlagged = typeof event === 'object' && event !== null && !Array.isArray(event) &&
        event.reconciliationRequired === true;
      return {
        id: payment.id,
        provider: payment.provider,
        providerPaymentId: payment.providerPaymentId,
        amount: payment.amount,
        currency: payment.currency,
        updatedAt: payment.updatedAt,
        order: payment.order,
        reasons: [
          ...(wasFlagged ? ['RECONCILIATION_REQUIRED'] : []),
          ...(payment.order.status === 'CANCELLED' ? ['ORDER_CANCELLED'] : []),
        ],
      };
    });
  }

  getOrder(id: string) {
    return this.prisma.order.findUnique({
      where: { id },
      select: {
        id: true, orderNumber: true, status: true, subtotal: true, discountTotal: true, shippingTotal: true,
        taxTotal: true, grandTotal: true, currency: true, shippingAddress: true, createdAt: true,
        user: { select: { id: true, name: true, email: true, phone: true } },
        items: { select: { productName: true, sku: true, quantity: true, unitPrice: true, lineTotal: true } },
        payments: { select: { provider: true, status: true, amount: true, currency: true } },
      },
    });
  }

  async updateOrderStatus(id: string, nextStatus: OrderStatus) {
    const allowedTransitions: Partial<Record<OrderStatus, readonly OrderStatus[]>> = {
      CONFIRMED: ['PROCESSING'], PROCESSING: ['SHIPPED'], SHIPPED: ['DELIVERED'],
    };
    return this.prisma.$transaction(async tx => {
      const order = await tx.order.findUnique({
        where: { id }, select: { status: true, payments: { select: { provider: true, status: true } } },
      });
      if (!order) throw new NotFoundException('Order not found');
      if (!allowedTransitions[order.status]?.includes(nextStatus)) {
        throw new BadRequestException(`Order cannot move from ${order.status} to ${nextStatus}`);
      }
      if (order.status === 'CONFIRMED' && !order.payments.some(p => p.provider === 'COD' || p.status === 'CAPTURED')) {
        throw new BadRequestException('Online payment must be captured before fulfillment can begin');
      }
      const updated = await tx.order.updateMany({ where: { id, status: order.status }, data: { status: nextStatus } });
      if (updated.count !== 1) throw new ConflictException('Order status changed; refresh and try again');
      return tx.order.findUnique({ where: { id }, select: { id: true, orderNumber: true, status: true, updatedAt: true } });
    }, { isolationLevel: 'Serializable' });
  }

  async listCustomers(query: PageQuery) {
    const { page, pageSize, skip } = pagination(query);
    const search = query.search?.trim();
    const where: Prisma.UserWhereInput = {
      role: 'CUSTOMER',
      ...(search ? { OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
      ] } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where, skip, take: pageSize, orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, email: true, phone: true, isActive: true, createdAt: true, _count: { select: { orders: true } } },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async getCustomer(id: string) {
    const customer = await this.prisma.user.findFirst({
      where: { id, role: 'CUSTOMER' },
      select: {
        id: true, name: true, email: true, phone: true, isActive: true, createdAt: true,
        orders: {
          take: 50, orderBy: { createdAt: 'desc' },
          select: { id: true, orderNumber: true, status: true, grandTotal: true, currency: true, createdAt: true, payments: { select: { provider: true, status: true, amount: true } } },
        },
      },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  async analytics() {
    const from = new Date();
    from.setDate(from.getDate() - 29);
    from.setHours(0, 0, 0, 0);
    const [totalOrders, pendingOrders, codOrders, capturedPayments, dailyRevenue, bestSelling, variants] = await Promise.all([
      this.prisma.order.count(),
      this.prisma.order.count({ where: { status: { in: ['PENDING', 'PAYMENT_PENDING'] } } }),
      this.prisma.payment.count({ where: { provider: 'COD', order: { status: { not: 'CANCELLED' } } } }),
      this.prisma.payment.aggregate({
        where: { status: 'CAPTURED', order: { status: { in: liveOrderStatuses } } },
        _sum: { amount: true },
      }),
      this.prisma.$queryRaw<Array<{ day: Date; revenue: Prisma.Decimal }>>(Prisma.sql`
        SELECT DATE_TRUNC('day', payment."createdAt") AS day, SUM(payment.amount) AS revenue
        FROM "Payment" payment
        JOIN "Order" commerce_order ON commerce_order.id = payment."orderId"
        WHERE payment.status = 'CAPTURED' AND commerce_order.status IN ('CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED') AND payment."createdAt" >= ${from}
        GROUP BY DATE_TRUNC('day', payment."createdAt")
        ORDER BY day ASC
      `),
      this.prisma.orderItem.groupBy({
        by: ['productId'],
        where: { order: { status: { in: liveOrderStatuses }, OR: [{ payments: { some: { provider: 'COD' } } }, { payments: { some: { status: 'CAPTURED' } } }] } },
        _sum: { quantity: true, lineTotal: true },
        orderBy: { _sum: { quantity: 'desc' } },
        take: 10,
      }),
      this.prisma.productVariant.findMany({
        where: { isActive: true, product: { status: 'ACTIVE' } },
        select: { id: true, sku: true, onHand: true, reserved: true, product: { select: { id: true, name: true } } },
      }),
    ]);
    const productIds = bestSelling.map(item => item.productId);
    const products = await this.prisma.product.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true, slug: true } });
    const productById = new Map(products.map(product => [product.id, product]));
    const lowStock = variants
      .filter(v => v.onHand - v.reserved <= 5)
      .map(v => ({ variantId: v.id, productId: v.product.id, productName: v.product.name, sku: v.sku, onHand: v.onHand, reserved: v.reserved, available: Math.max(0, v.onHand - v.reserved) }));
    return {
      totalOrders, paidRevenue: capturedPayments._sum.amount ?? 0,
      codOrders, pendingOrders,
      pendingPayments: await this.prisma.payment.count({ where: { status: { in: ['CREATED', 'AUTHORIZED'] }, provider: { not: 'COD' } } }),
      bestSellingProducts: bestSelling.map(item => ({
        ...productById.get(item.productId), unitsSold: item._sum.quantity ?? 0, orderValue: item._sum.lineTotal ?? 0,
      })),
      lowStockProducts: lowStock,
      salesOverTime: dailyRevenue.map(row => ({ date: row.day, paidRevenue: row.revenue })),
    };
  }

  private async assertCategoryAvailable(categoryId: string | null | undefined, productWillBeActive: boolean) {
    if (!categoryId) return;
    const category = await this.prisma.category.findUnique({ where: { id: categoryId }, select: { isActive: true } });
    if (!category) throw new NotFoundException('Category not found');
    if (productWillBeActive && !category.isActive) throw new BadRequestException('An active product must use an active category');
  }

  private async assertVariantCanBeDeactivated(
    tx: Prisma.TransactionClient,
    productId: string,
    variant: { isActive: boolean; reserved: number; product: { status: ProductStatus } },
  ) {
    if (!variant.isActive) return;
    if (variant.reserved > 0) throw new BadRequestException('A variant with reserved stock cannot be deactivated');
    if (variant.product.status === 'ACTIVE' && await tx.productVariant.count({ where: { productId, isActive: true } }) <= 1) {
      throw new BadRequestException('An active product must retain at least one active variant');
    }
  }

  private validateSalePrice(basePrice: number, compareAtPrice?: number | null) {
    if (compareAtPrice != null && compareAtPrice <= basePrice) {
      throw new BadRequestException('Compare-at price must be greater than the selling price');
    }
  }

  private isUniqueViolation(error: unknown): error is Prisma.PrismaClientKnownRequestError {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private isTransactionConflict(error: unknown): error is Prisma.PrismaClientKnownRequestError {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
  }
}
