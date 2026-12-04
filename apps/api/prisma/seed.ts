import { PrismaClient, ProductStatus } from '@prisma/client';

const prisma = new PrismaClient();

const categories = [
  { name: 'Sarees', slug: 'sarees', description: 'Timeless drapes for every celebration.', sortOrder: 1, imageUrl: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=900&q=85' },
  { name: 'Lehengas', slug: 'lehengas', description: 'Statement silhouettes, made for the moment.', sortOrder: 2, imageUrl: 'https://images.unsplash.com/photo-1583391733956-6c78276477e7?auto=format&fit=crop&w=900&q=85' },
  { name: 'Kurtas', slug: 'kurtas', description: 'Everyday elegance, beautifully considered.', sortOrder: 3, imageUrl: 'https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=900&q=85' },
  { name: 'Occasion Wear', slug: 'occasion-wear', description: 'For the days you will always remember.', sortOrder: 4, imageUrl: 'https://images.unsplash.com/photo-1610030469668-8e9f641aaf7a?auto=format&fit=crop&w=900&q=85' },
];

const products = [
  { name: 'Gulabi Noor Saree', slug: 'gulabi-noor-saree', categorySlug: 'sarees', description: 'A romantic rose-toned drape with delicate detailing for celebrations and intimate gatherings.', basePrice: 4290, compareAtPrice: 5490, isFeatured: true, tags: ['saree', 'rose', 'occasion'], image: 'https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1000&q=85' },
  { name: 'Meher Embroidered Lehenga', slug: 'meher-embroidered-lehenga', categorySlug: 'lehengas', description: 'Intricate embroidery and a graceful silhouette inspired by heirloom craftsmanship.', basePrice: 12990, compareAtPrice: 15990, isFeatured: true, tags: ['lehenga', 'embroidered', 'bridal'], image: 'https://images.unsplash.com/photo-1583391733956-6c78276477e7?auto=format&fit=crop&w=1000&q=85' },
  { name: 'Aabha Festive Kurta Set', slug: 'aabha-festive-kurta-set', categorySlug: 'kurtas', description: 'A polished festive set that balances comfort with understated detail.', basePrice: 2890, compareAtPrice: null, isFeatured: true, tags: ['kurta', 'festive', 'set'], image: 'https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1000&q=85' },
  { name: 'Zari Raat Anarkali', slug: 'zari-raat-anarkali', categorySlug: 'occasion-wear', description: 'A deep jewel-toned anarkali with a luminous finish for evening occasions.', basePrice: 6990, compareAtPrice: 7990, isFeatured: true, tags: ['anarkali', 'zari', 'occasion'], image: 'https://images.unsplash.com/photo-1610030469668-8e9f641aaf7a?auto=format&fit=crop&w=1000&q=85' },
];

async function main() {
  for (const category of categories) {
    await prisma.category.upsert({ where: { slug: category.slug }, update: category, create: category });
  }
  for (const item of products) {
    const category = await prisma.category.findUniqueOrThrow({ where: { slug: item.categorySlug } });
    const { categorySlug, image, ...productData } = item;
    const product = await prisma.product.upsert({
      where: { slug: item.slug },
      update: { ...productData, categoryId: category.id, status: ProductStatus.ACTIVE },
      create: { ...productData, categoryId: category.id, status: ProductStatus.ACTIVE },
    });
    const mediaExists = await prisma.productMedia.findFirst({ where: { productId: product.id, url: image } });
    if (!mediaExists) await prisma.productMedia.create({ data: { productId: product.id, url: image, alt: item.name, sortOrder: 0 } });
    await prisma.productVariant.upsert({
      where: { sku: `${item.slug.toUpperCase().replaceAll('-', '-')}-FREE` },
      update: {},
      create: { productId: product.id, sku: `${item.slug.toUpperCase()}-FREE`, size: 'Free Size', onHand: 10 },
    });
  }
  console.log('Saawariya seed data created.');
}

main().finally(async () => prisma.$disconnect());
