import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { CatalogueService } from './catalogue.service';

@Controller()
export class CatalogueController {
  constructor(private readonly catalogue: CatalogueService) {}

  @Get('categories')
  categories() { return this.catalogue.categories(); }

  @Get('products')
  products(@Query('category') category?: string, @Query('q') q?: string, @Query('limit') limit?: string) {
    const parsedLimit = limit ? Number(limit) : 24;
    return this.catalogue.products({ category, q, limit: Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 24 });
  }

  @Get('products/:slug')
  async product(@Param('slug') slug: string) {
    const product = await this.catalogue.productBySlug(slug);
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }
}
