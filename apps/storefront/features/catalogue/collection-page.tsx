"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ProductCard } from "@/components/product-card";
import { useCatalogue } from "@/lib/catalogue-client";
import { CatalogueImage } from "@/components/catalogue-image";

export function CollectionPage({ title, subtitle, categorySlug }: { title?: string; subtitle?: string; categorySlug?: string }) {
  const { products, categories, loading, error } = useCatalogue();
  const [sort, setSort] = useState("featured");
  const [filter, setFilter] = useState("All pieces");
  const [selectedCategory, setSelectedCategory] = useState("");
  const currentCategory = categorySlug ? categories.find(category => category.slug === categorySlug) : undefined;
  const isFeaturedCollection = categorySlug === "bestsellers";
  const hasFeaturedProducts = products.some(product => product.isFeatured);
  const pageTitle = isFeaturedCollection ? "Featured edit" : currentCategory?.name ?? title ?? categorySlug?.split("-").map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(" ") ?? "Collections";
  const pageSubtitle = isFeaturedCollection
    ? hasFeaturedProducts ? "A selection of products marked as featured." : "No products are marked featured yet; showing all available pieces."
    : currentCategory?.subtitle ?? subtitle ?? "Thoughtfully chosen, beautifully remembered";

  const items = useMemo(() => {
    let list = products.filter(product => {
      if (isFeaturedCollection) return hasFeaturedProducts ? product.isFeatured : true;
      if (categorySlug === "new-arrivals") return product.badge === "New arrival";
      if (categorySlug) return Boolean(currentCategory) && product.categorySlug === categorySlug;
      if (selectedCategory) return product.categorySlug === selectedCategory;
      return true;
    });
    if (filter === "Under ₹8,000") list = list.filter(product => product.price < 8000);
    if (filter === "Featured") list = list.filter(product => product.isFeatured);
    if (sort === "price-low") list = [...list].sort((a, b) => a.price - b.price);
    if (sort === "price-high") list = [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [categorySlug, currentCategory, filter, hasFeaturedProducts, isFeaturedCollection, products, selectedCategory, sort]);

  if (loading) return <main><SiteHeader/><p role="status" className="mx-auto max-w-[1440px] px-5 py-20 text-center text-sm text-ink/60">Loading the catalogue…</p><SiteFooter/></main>;
  if (error) return <main><SiteHeader/><p role="alert" className="mx-auto max-w-[1440px] px-5 py-20 text-center text-sm text-wine-900">The catalogue is unavailable. Please try again shortly.</p><SiteFooter/></main>;

  return <main>
    <SiteHeader/>
    <section className="relative min-h-[270px] overflow-hidden bg-wine-900 sm:min-h-[310px] lg:min-h-[360px]">
      {currentCategory?.image ? (
        <div className="absolute inset-y-0 right-0 w-[44%] max-w-[500px]">
          <CatalogueImage
            src={currentCategory.image}
            alt={currentCategory.imageAlt}
            fill
            sizes="(max-width: 640px) 44vw, 500px"
            className="object-cover object-[center_40%]"
          />
        </div>
      ) : (
        <CatalogueImage
          src="https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1800&q=85"
          alt="Indian textile collection"
          fill
          sizes="100vw"
          className="object-cover object-center opacity-35"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-wine-950 via-wine-950/90 to-wine-950/35"/>
      <div className="relative mx-auto min-h-[270px] w-full max-w-[1440px] px-5 pb-10 pt-16 sm:min-h-[310px] sm:px-10 sm:pb-14 lg:min-h-[360px] lg:px-12">
        <div className="relative z-10 max-w-[72%] sm:max-w-[68%]">
          <p className="mb-3 text-[9px] uppercase tracking-[.24em] text-gold-300"><Link href="/" className="underline-offset-2 hover:underline">Home</Link> / Collections</p>
          <h1 className="font-display text-5xl text-ivory-50 sm:text-6xl lg:text-7xl">{pageTitle}</h1>
          <p className="mt-3 text-sm text-ivory-50/70">{pageSubtitle}</p>
        </div>
      </div>
    </section>
    <section className="mx-auto max-w-[1440px] px-5 py-8 sm:px-8 lg:px-12">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4 border-b border-wine-900/10 pb-5">
        <p className="text-xs text-ink/55">Showing <span className="font-semibold text-wine-900">{items.length}</span> pieces</p>
        <div className="flex flex-wrap gap-2">
          {!categorySlug && <select aria-label="Filter by category" value={selectedCategory} onChange={event => setSelectedCategory(event.target.value)} className="border border-wine-900/15 bg-transparent px-3 py-2.5 text-[10px] uppercase tracking-wider text-wine-900">
            <option value="">All categories</option>
            {categories.map(category => <option key={category.slug} value={category.slug}>{category.name}</option>)}
          </select>}
          <div className="relative">
            <select aria-label="Filter products" value={filter} onChange={event => setFilter(event.target.value)} className="appearance-none border border-wine-900/15 bg-transparent py-2.5 pl-3 pr-8 text-[10px] uppercase tracking-wider text-wine-900">
              <option>All pieces</option><option>Under ₹8,000</option><option>Featured</option>
            </select>
            <SlidersHorizontal size={13} className="pointer-events-none absolute right-3 top-3 text-wine-900"/>
          </div>
          <div className="relative">
            <select aria-label="Sort products" value={sort} onChange={event => setSort(event.target.value)} className="appearance-none border border-wine-900/15 bg-transparent py-2.5 pl-3 pr-8 text-[10px] uppercase tracking-wider text-wine-900">
              <option value="featured">Sort: Featured</option><option value="price-low">Price: Low to high</option><option value="price-high">Price: High to low</option>
            </select>
            <ChevronDown size={13} className="pointer-events-none absolute right-3 top-3 text-wine-900"/>
          </div>
        </div>
      </div>
      {items.length
        ? <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6">{items.map((product, index) => <ProductCard key={product.id} product={product} index={index}/>)}</div>
        : <div className="py-20 text-center"><h2 className="font-display text-3xl text-wine-900">This edit is on its way.</h2><p className="mt-2 text-sm text-ink/55">Try another collection to find your moment.</p><Link href="/collections" className="mt-6 inline-block border-b border-wine-900 pb-1 text-xs uppercase tracking-widest">Explore all collections</Link></div>}
    </section>
    <SiteFooter/>
  </main>;
}
