"use client";

import { useEffect, useState } from "react";
import type { Product } from "@/lib/products";

export type StoreCategory = { name: string; slug: string; subtitle: string; image: string; imageAlt: string };
export const APPROVED_CATEGORY_SLUGS = {
  designerSarees: "designer-sarees",
  celebrityInspiredLehenga: "bollywood-lehenga",
  designerDresses: "designer-dresses",
  bridals: "bridals",
  silksMuseum: "silks-museum",
} as const;

const approvedCategoryNames: Array<{ slug: string; name: string }> = [
  { slug: APPROVED_CATEGORY_SLUGS.designerSarees, name: "Designer Sarees" },
  { slug: APPROVED_CATEGORY_SLUGS.celebrityInspiredLehenga, name: "Celebrity Inspired Lehenga" },
  { slug: APPROVED_CATEGORY_SLUGS.designerDresses, name: "Designer dresses" },
  { slug: APPROVED_CATEGORY_SLUGS.bridals, name: "Bridals" },
  { slug: APPROVED_CATEGORY_SLUGS.silksMuseum, name: "Silk’s museum" },
];

const categoryImageAlts: Record<string, string> = {
  "designer-sarees": "Gold sequined pre-draped saree displayed against colorful fabric shelves",
  "silks-museum": "Olive and rose lehenga with an embellished blouse and matching dupatta",
};

type ApiProduct = {
  id: string; slug: string; name: string; description?: string | null;
  shortDescription?: string | null; basePrice: string | number; compareAtPrice?: string | number | null;
  isFeatured?: boolean; tags?: string[];
  category?: { name?: string; slug?: string } | null;
  media?: Array<{ url: string; alt?: string | null; kind?: string; sortOrder?: number }>;
  variants?: Array<{ id: string; sku?: string | null; color?: string | null; size?: string | null; onHand?: number; reserved?: number; isActive?: boolean; price?: string | number | null }>;
};
export type ApiCategory = { id: string; name: string; slug: string; description?: string | null; imageUrl?: string | null; isActive?: boolean; sortOrder?: number };
const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");

function mapCategories(data: ApiCategory[]): StoreCategory[] {
  const categoriesBySlug = new Map(data.map(category => [category.slug, category]));
  return approvedCategoryNames.flatMap(({ slug, name }) => {
    const category = categoriesBySlug.get(slug);
    if (!category) return [];
    return [{
      name,
      slug: category.slug,
      subtitle: category.description || "",
      image: category.imageUrl || "",
      imageAlt: categoryImageAlts[category.slug] || `${name} collection`,
    }];
  });
}

function categoryDisplayName(slug?: string, fallback?: string) {
  return approvedCategoryNames.find(category => category.slug === slug)?.name || fallback || "Occasion Wear";
}

function mapProduct(item: ApiProduct): Product {
  const firstVariant = item.variants?.find((v) =>
    v.isActive !== false && (v.onHand ?? 0) - (v.reserved ?? 0) > 0,
  ) || item.variants?.find((v) => v.isActive !== false);
  const price = Number(firstVariant?.price ?? item.basePrice) || 0;
  const compareAt = item.compareAtPrice == null ? undefined : Number(item.compareAtPrice);
  const media = item.media
    ?.slice()
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .filter(item => item.kind === undefined || item.kind === "IMAGE");
  return {
    id: item.id,
    variantId: firstVariant?.id,
    variants: item.variants?.filter(v => v.isActive !== false).map(v => ({
      id: v.id,
      sku: v.sku,
      size: v.size,
      color: v.color,
      price: v.price == null ? null : Number(v.price),
      onHand: v.onHand,
      reserved: v.reserved,
    })),
    media,
    slug: item.slug,
    name: item.name,
    category: categoryDisplayName(item.category?.slug, item.category?.name),
    categorySlug: item.category?.slug,
    price,
    ...(compareAt && compareAt > price ? { originalPrice: compareAt } : {}),
    color: firstVariant?.color || "Signature palette",
    image: media?.[0]?.url || "",
    sku: firstVariant?.sku || undefined,
    shortDescription: item.shortDescription || undefined,
    isFeatured: item.isFeatured === true,
    ...(item.tags?.includes("new-arrival") ? { badge: "New arrival" } : item.isFeatured ? { badge: "Featured" } : {}),
    description: item.description || "Thoughtfully designed Indian occasionwear.",
  };
}

export function useStoreCategories() {
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${apiBase}/categories`, { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("Category API unavailable");
        const data = await response.json() as ApiCategory[];
        if (!Array.isArray(data)) throw new Error("Unexpected category response");
        setCategories(mapCategories(data));
      })
      .catch(error => {
        if (!(error instanceof Error && error.name === "AbortError")) setCategories([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  return { categories, loading };
}

export function useCatalogue() {
  const [items, setItems] = useState<Product[]>([]);
  const [storeCategories, setStoreCategories] = useState<StoreCategory[]>([]);
  const [source, setSource] = useState<"loading" | "api" | "unavailable">("loading");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const [productsResponse, categoriesResponse] = await Promise.all([
          fetch(`${apiBase}/products?limit=100`, { signal: controller.signal, cache: "no-store" }),
          fetch(`${apiBase}/categories`, { signal: controller.signal, cache: "no-store" }),
        ]);
        if (!productsResponse.ok || !categoriesResponse.ok) throw new Error("Catalogue API unavailable");
        const [productData, categoryData] = await Promise.all([productsResponse.json(), categoriesResponse.json()]) as [ApiProduct[], ApiCategory[]];
        if (!Array.isArray(productData) || !Array.isArray(categoryData)) throw new Error("Unexpected catalogue response");
        setItems(productData.map(mapProduct));
        setStoreCategories(mapCategories(categoryData));
        setSource("api");
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        setItems([]);
        setStoreCategories([]);
        setSource("unavailable");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  return { products: items, categories: storeCategories, source, loading, error: source === "unavailable" };
}

export function useProductBySlug(slug: string) {
  const [product, setProduct] = useState<Product | null>(null);
  const [productLoading, setProductLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setProduct(null);
    setProductLoading(true);
    setError(false);
    async function load() {
      try {
        const response = await fetch(`${apiBase}/products/${encodeURIComponent(slug)}`, { cache: "no-store" });
        if (!response.ok) {
          if (!cancelled && response.status >= 500) setError(true);
          return;
        }
        const data = await response.json() as ApiProduct;
        if (!cancelled) setProduct(mapProduct(data));
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setProductLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [slug]);

  return { product, loading: productLoading, error };
}
