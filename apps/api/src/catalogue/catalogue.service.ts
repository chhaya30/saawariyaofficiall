import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CatalogueService {
  constructor(private readonly prisma: PrismaService) {}

  categories() {
    return this.prisma.category.findMany({
      where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, slug: true, description: true, imageUrl: true },
    });
  }

  products(filters: { category?: string; q?: string; limit: number }) {
    const search = filters.q?.trim();
    return this.prisma.product.findMany({
      where: {
        status: 'ACTIVE',
        ...(filters.category ? { category: { slug: filters.category, isActive: true } } : {}),
        ...(search ? { OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
          { tags: { has: search.toLowerCase() } },
        ] } : {}),
      },
      take: filters.limit,
      orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
      include: { category: { select: { name: true, slug: true } }, media: { orderBy: { sortOrder: 'asc' }, take: 1 }, variants: { where: { isActive: true }, select: { id: true, size: true, color: true, onHand: true, isActive: true, price: true } } },
    });
  }

  productBySlug(slug: string) {
    return this.prisma.product.findFirst({
      where: { slug, status: 'ACTIVE' },
      include: { category: true, media: { orderBy: { sortOrder: 'asc' } }, variants: { where: { isActive: true } } },
    });
  }
}
