import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CartActivityType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CartActivityService } from './cart-activity.service';
import { MergeGuestCartDto } from './dto/cart-activity.dto';
import { UpdateAddressDto } from './dto/address.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: CartActivityService,
  ) {}

  profile(userId: string) { return this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true } }); }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    if (dto.name === undefined && dto.phone === undefined) {
      throw new BadRequestException('Provide a name or phone number to update');
    }
    const name = dto.name?.trim();
    if (dto.name !== undefined && (!name || name.length < 2)) {
      throw new BadRequestException('Name must contain at least 2 characters');
    }
    const phone = dto.phone === undefined ? undefined : dto.phone?.trim() || null;
    try {
      return await this.prisma.user.update({
        where: { id: userId },
        data: { ...(name ? { name } : {}), ...(phone !== undefined ? { phone } : {}) },
        select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('That phone number is already in use');
      }
      throw error;
    }
  }

  addresses(userId: string) { return this.prisma.address.findMany({ where: { userId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] }); }

  async addAddress(userId: string, dto: import('./dto/address.dto').AddressDto) {
    return this.prisma.$transaction(async tx => {
      if (dto.isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      const count = await tx.address.count({ where: { userId } });
      return tx.address.create({ data: { ...dto, country: dto.country ?? 'India', isDefault: dto.isDefault ?? count === 0, userId } });
    });
  }

  async updateAddress(userId: string, id: string, dto: UpdateAddressDto) {
    if (!Object.values(dto).some(value => value !== undefined)) {
      throw new BadRequestException('Provide at least one address field to update');
    }
    return this.prisma.$transaction(async tx => {
      const address = await tx.address.findFirst({ where: { id, userId }, select: { id: true } });
      if (!address) throw new NotFoundException('Address not found');
      if (dto.isDefault === true) {
        await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      return tx.address.update({ where: { id }, data: dto });
    });
  }

  async deleteAddress(userId: string, id: string) {
    const address = await this.prisma.address.findFirst({ where: { id, userId } });
    if (!address) throw new NotFoundException('Address not found');
    await this.prisma.address.delete({ where: { id } });
    if (address.isDefault) {
      const next = await this.prisma.address.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } });
      if (next) await this.prisma.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
    return { deleted: true };
  }

  async get(userId: string) {
    const cart = await this.prisma.cart.findUnique({ where: { userId }, include: { items: { include: { product: { include: { media: { orderBy: { sortOrder: 'asc' }, take: 1 } } }, variant: true } } } });
    return cart ?? { id: null, userId, items: [] };
  }

  async add(userId: string, productId: string, variantId: string, quantity: number) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new BadRequestException('quantity must be between 1 and 20');
    await this.prisma.$transaction(async tx => {
      const variant = await tx.productVariant.findFirst({ where: { id: variantId, productId, isActive: true, product: { status: 'ACTIVE' } } });
      if (!variant) throw new NotFoundException('Active product variant not found');
      const cart = await tx.cart.upsert({ where: { userId }, create: { userId }, update: {} });
      const existing = await tx.cartItem.findFirst({ where: { cartId: cart.id, productId, variantId } });
      const nextQty = (existing?.quantity ?? 0) + quantity;
      if (nextQty > 20) throw new BadRequestException('Maximum 20 units per cart line');
      if (variant.onHand - variant.reserved < nextQty) throw new BadRequestException('Requested quantity exceeds currently available stock');
      if (existing) await tx.cartItem.update({ where: { id: existing.id }, data: { quantity: nextQty } });
      else await tx.cartItem.create({ data: { cartId: cart.id, productId, variantId, quantity } });
      const total = await tx.cartItem.aggregate({ where: { cartId: cart.id }, _sum: { quantity: true } });
      await this.activity.record(tx, {
        eventType: CartActivityType.ADD_TO_CART,
        cartId: cart.id,
        customerId: userId,
        productId,
        variantId,
        quantity,
        itemCount: total._sum.quantity ?? 0,
      });
    });
    return this.get(userId);
  }

  async update(userId: string, itemId: string, quantity: number) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new BadRequestException('quantity must be between 1 and 20');
    await this.prisma.$transaction(async tx => {
      const item = await tx.cartItem.findFirst({ where: { id: itemId, cart: { userId } }, include: { variant: true } });
      if (!item) throw new NotFoundException('Cart item not found');
      if (!item.variant || item.variant.onHand - item.variant.reserved < quantity) throw new BadRequestException('Requested quantity exceeds currently available stock');
      if (item.quantity === quantity) return;
      await tx.cartItem.update({ where: { id: itemId }, data: { quantity } });
      const total = await tx.cartItem.aggregate({ where: { cartId: item.cartId }, _sum: { quantity: true } });
      await this.activity.record(tx, {
        eventType: CartActivityType.CART_QUANTITY_UPDATED,
        cartId: item.cartId,
        customerId: userId,
        productId: item.productId,
        variantId: item.variantId,
        quantity,
        previousQuantity: item.quantity,
        itemCount: total._sum.quantity ?? 0,
      });
    });
    return this.get(userId);
  }

  async remove(userId: string, itemId: string) {
    await this.prisma.$transaction(async tx => {
      const item = await tx.cartItem.findFirst({ where: { id: itemId, cart: { userId } } });
      if (!item) throw new NotFoundException('Cart item not found');
      await tx.cartItem.delete({ where: { id: itemId } });
      const total = await tx.cartItem.aggregate({ where: { cartId: item.cartId }, _sum: { quantity: true } });
      await this.activity.record(tx, {
        eventType: CartActivityType.REMOVE_FROM_CART,
        cartId: item.cartId,
        customerId: userId,
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
        itemCount: total._sum.quantity ?? 0,
      });
    });
    return this.get(userId);
  }

  async clear(userId: string) {
    await this.prisma.$transaction(async tx => {
      const cart = await tx.cart.findUnique({ where: { userId } });
      if (!cart) return;
      const items = await tx.cartItem.findMany({ where: { cartId: cart.id } });
      if (items.length === 0) return;
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      for (const item of items) {
        await this.activity.record(tx, {
          eventType: CartActivityType.REMOVE_FROM_CART,
          cartId: cart.id,
          customerId: userId,
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
          itemCount: 0,
        });
      }
    });
    return this.get(userId);
  }

  async mergeGuestCart(userId: string, dto: MergeGuestCartDto) {
    const mergedItems = new Map<string, { productId: string; variantId: string; quantity: number }>();
    for (const item of dto.items) {
      const key = `${item.productId}:${item.variantId}`;
      const current = mergedItems.get(key);
      const quantity = (current?.quantity ?? 0) + item.quantity;
      if (quantity > 20) throw new BadRequestException('Maximum 20 units per cart line');
      mergedItems.set(key, { productId: item.productId, variantId: item.variantId, quantity });
    }

    await this.prisma.$transaction(async tx => {
      await this.activity.lockGuestCart(tx, dto.anonymousCartId);
      const existingMerge = await tx.cartActivityEvent.findUnique({
        where: { eventKey: `merge:${dto.anonymousCartId}` },
        select: { customerId: true, eventType: true },
      });
      if (existingMerge) {
        if (existingMerge.customerId !== userId || existingMerge.eventType !== CartActivityType.CART_MERGED) {
          throw new BadRequestException('This guest cart has already been linked to another account');
        }
        return;
      }

      const cart = await tx.cart.upsert({ where: { userId }, create: { userId }, update: {} });
      for (const item of mergedItems.values()) {
        const variant = await tx.productVariant.findFirst({
          where: {
            id: item.variantId,
            productId: item.productId,
            isActive: true,
            product: { status: 'ACTIVE' },
          },
        });
        if (!variant) throw new NotFoundException('Active product variant not found');

        const existing = await tx.cartItem.findFirst({
          where: { cartId: cart.id, productId: item.productId, variantId: item.variantId },
        });
        const totalQuantity = (existing?.quantity ?? 0) + item.quantity;
        if (totalQuantity > 20) throw new BadRequestException('Maximum 20 units per cart line');
        if (variant.onHand - variant.reserved < totalQuantity) {
          throw new BadRequestException('Requested quantity exceeds currently available stock');
        }
        if (existing) {
          await tx.cartItem.update({ where: { id: existing.id }, data: { quantity: totalQuantity } });
        } else {
          await tx.cartItem.create({
            data: {
              cartId: cart.id,
              productId: item.productId,
              variantId: item.variantId,
              quantity: item.quantity,
            },
          });
        }
      }

      const total = await tx.cartItem.aggregate({ where: { cartId: cart.id }, _sum: { quantity: true } });
      await this.activity.mergeGuestCart(tx, {
        anonymousCartId: dto.anonymousCartId,
        customerId: userId,
        cartId: cart.id,
        items: [...mergedItems.values()],
        itemCount: total._sum.quantity ?? 0,
      });
    });

    return this.get(userId);
  }

  async wishlist(userId: string) {
    return this.prisma.wishlistItem.findMany({ where: { userId, product: { status: 'ACTIVE' } }, include: { product: { include: { media: { orderBy: { sortOrder: 'asc' }, take: 1 } } } }, orderBy: { createdAt: 'desc' } });
  }

  async addWishlist(userId: string, productId: string) {
    const product = await this.prisma.product.findFirst({ where: { id: productId, status: 'ACTIVE' } });
    if (!product) throw new NotFoundException('Product not found');
    await this.prisma.wishlistItem.upsert({ where: { userId_productId: { userId, productId } }, create: { userId, productId }, update: {} });
    return this.wishlist(userId);
  }

  async removeWishlist(userId: string, productId: string) {
    await this.prisma.wishlistItem.deleteMany({ where: { userId, productId } });
    return this.wishlist(userId);
  }
}
