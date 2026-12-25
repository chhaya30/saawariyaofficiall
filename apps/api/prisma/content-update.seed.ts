import { Prisma, PrismaClient, ProductStatus } from '@prisma/client';

const prisma = new PrismaClient();

const categoryBanners = [
  {
    slug: 'designer-sarees',
    imageUrl: '/images/collections/net-sequin-pre-draped-saree.webp',
  },
  {
    slug: 'silks-museum',
    imageUrl: '/images/collections/banarasi-silk-lehenga.webp',
  },
] as const;

const products = [
  {
    name: 'Limone net fabric',
    slug: 'limone-net-fabric',
    categorySlug: 'designer-sarees',
    description:
      'The image shows a rose-brown lehenga with dense embellishment across the fitted bodice and floral motifs on the skirt. A sheer matching drape frames the ensemble.',
    shortDescription: 'Rose-brown embellished lehenga with a sheer matching drape.',
    imageUrl: '/images/products/limone-net-fabric.webp',
    imageAlt:
      'Rose-brown lehenga with an embellished fitted bodice, floral skirt motifs and sheer matching drape.',
    skuPrefix: 'LIMONE-NET-FABRIC',
  },
  {
    name: 'Banarasi silk lehenga',
    slug: 'banarasi-silk-lehenga',
    categorySlug: 'silks-museum',
    description:
      'In olive and rose tones, this lehenga features woven Banarasi motifs, beaded tassels, an embellished corset blouse and a matching dupatta with a scalloped border.',
    shortDescription:
      'Olive and rose Banarasi lehenga with a matching embellished blouse and dupatta.',
    imageUrl: '/images/products/banarasi-silk-lehenga.webp',
    imageAlt:
      'Olive and rose lehenga with woven motifs, beaded tassels, an embellished corset blouse and matching dupatta.',
    skuPrefix: 'BANARASI-SILK-LEHENGA',
  },
] as const;

const sizes = ['M', 'L', 'XL', 'XXL'] as const;

const celebrityLehengaDescriptions = [
  {
    slug: 'meher-embroidered-lehenga',
    description:
      'Intricate embroidery and a graceful silhouette shape the Meher Embroidered Lehenga. Inspired by heirloom craftsmanship, it is Indian occasionwear for moments that matter.',
  },
] as const;

async function main() {
  await prisma.$transaction(async tx => {
    for (const banner of categoryBanners) {
      const category = await tx.category.findUnique({ where: { slug: banner.slug } });
      if (!category) {
        throw new Error(`Required catalogue category "${banner.slug}" was not found.`);
      }
      await tx.category.update({
        where: { id: category.id },
        data: { imageUrl: banner.imageUrl },
      });
    }

    const celebrityLehengaCategory = await tx.category.findUnique({
      where: { slug: 'bollywood-lehenga' },
    });
    if (!celebrityLehengaCategory) {
      throw new Error('Required catalogue category "bollywood-lehenga" was not found.');
    }
    for (const item of celebrityLehengaDescriptions) {
      const product = await tx.product.findUnique({
        where: { slug: item.slug },
        select: { id: true, categoryId: true },
      });
      if (!product || product.categoryId !== celebrityLehengaCategory.id) {
        throw new Error(`Expected "${item.slug}" in the Bollywood Lehenga category.`);
      }
      await tx.product.update({
        where: { id: product.id },
        data: { description: item.description },
      });
    }

    for (const item of products) {
      const category = await tx.category.findUnique({
        where: { slug: item.categorySlug },
      });
      if (!category) {
        throw new Error(`Required catalogue category "${item.categorySlug}" was not found.`);
      }

      const existingProduct = await tx.product.findUnique({
        where: { slug: item.slug },
      });
      const product = existingProduct
        ? await tx.product.update({
            where: { id: existingProduct.id },
            data: {
              name: item.name,
              categoryId: category.id,
              description: item.description,
              shortDescription: item.shortDescription,
              status: ProductStatus.DRAFT,
            },
          })
        : await tx.product.create({
            data: {
              name: item.name,
              slug: item.slug,
              categoryId: category.id,
              description: item.description,
              shortDescription: item.shortDescription,
              basePrice: new Prisma.Decimal(0),
              status: ProductStatus.DRAFT,
            },
          });

      await tx.productMedia.deleteMany({
        where: { productId: product.id, url: { not: item.imageUrl } },
      });
      const existingMedia = await tx.productMedia.findFirst({
        where: { productId: product.id, url: item.imageUrl },
      });
      if (existingMedia) {
        await tx.productMedia.update({
          where: { id: existingMedia.id },
          data: { alt: item.imageAlt, kind: 'IMAGE', sortOrder: 0 },
        });
      } else {
        await tx.productMedia.create({
          data: {
            productId: product.id,
            url: item.imageUrl,
            alt: item.imageAlt,
            kind: 'IMAGE',
            sortOrder: 0,
          },
        });
      }

      for (const size of sizes) {
        const sku = `${item.skuPrefix}-${size}`;
        const existingVariant = await tx.productVariant.findUnique({ where: { sku } });
        if (existingVariant && existingVariant.productId !== product.id) {
          throw new Error(`Variant SKU "${sku}" belongs to a different product.`);
        }
        if (!existingVariant) {
          await tx.productVariant.create({
            data: {
              productId: product.id,
              sku,
              size,
              onHand: 0,
            },
          });
        }
      }
    }
  });

  console.log('Content updates applied. Draft product prices and stock need admin review.');
}

main()
  .catch(error => {
    console.error('Content update seed failed.', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
