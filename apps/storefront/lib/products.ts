export type ProductVariant = {
  id: string;
  sku?: string | null;
  size?: string | null;
  color?: string | null;
  price?: number | null;
  onHand?: number;
  reserved?: number;
};
export type ProductMedia = {
  url: string;
  alt?: string | null;
  kind?: string;
  sortOrder?: number;
};
export type Product = {
  id: string;
  variantId?: string;
  variants?: ProductVariant[];
  media?: ProductMedia[];
  slug?: string;
  name: string;
  category: string;
  categorySlug?: string;
  price: number;
  originalPrice?: number;
  color: string;
  image: string;
  sku?: string;
  shortDescription?: string;
  isFeatured?: boolean;
  badge?: string;
  description: string;
};
export const formatPrice = (price: number) => `₹${price.toLocaleString("en-IN")}`;
