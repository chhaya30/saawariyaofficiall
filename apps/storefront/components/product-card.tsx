"use client";
import Link from "next/link";
import { Heart, ShoppingBag, ArrowUpRight } from "lucide-react";
import { motion } from "framer-motion";
import { Product, formatPrice } from "@/lib/products";
import { useStore } from "@/components/store-provider";
import { CatalogueImage } from "@/components/catalogue-image";

export function ProductCard({ product, index = 0 }: { product: Product; index?: number }) {
  const { wishlist, toggleWishlist, addToBag } = useStore(); const liked = wishlist.includes(product.id);
  return <motion.article initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }} transition={{ duration: .45, delay: Math.min(index * .06, .24) }} className="group min-w-0">
    <div className="relative aspect-[3/4] overflow-hidden bg-ivory-100">
      <Link href={`/products/${product.slug || product.id}`} className="absolute inset-0 z-[1]" aria-label={`View ${product.name}`}><span className="sr-only">View product</span></Link>
      <CatalogueImage src={product.image} alt={product.name} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" className="object-cover transition duration-700 ease-out group-hover:scale-[1.045]" fallbackClassName="text-wine-900/35"/>
      {product.badge && <span className="absolute left-3 top-3 z-[2] bg-ivory-50/90 px-2.5 py-1.5 text-[8px] font-semibold uppercase tracking-[.16em] text-wine-900 backdrop-blur-sm">{product.badge}</span>}
      <button onClick={() => toggleWishlist(product.id)} aria-label={liked ? "Remove from wishlist" : "Add to wishlist"} className={`absolute right-3 top-3 z-[3] grid h-9 w-9 place-items-center rounded-full backdrop-blur-sm transition ${liked ? "bg-wine-800 text-white" : "bg-ivory-50/90 text-wine-900 hover:bg-white"}`}><Heart size={16} fill={liked ? "currentColor" : "none"} strokeWidth={1.5}/></button>
      <button onClick={() => addToBag(product)} className="absolute bottom-3 left-3 right-3 z-[3] flex translate-y-2 items-center justify-center gap-2 bg-ivory-50/95 py-3 text-[9px] font-semibold uppercase tracking-[.17em] text-wine-900 opacity-0 backdrop-blur-sm transition duration-300 hover:bg-wine-800 hover:text-white group-hover:translate-y-0 group-hover:opacity-100 focus:translate-y-0 focus:opacity-100"><ShoppingBag size={14}/> Add to bag</button>
      <Link href={`/products/${product.slug || product.id}`} className="absolute bottom-3 right-3 z-[2] grid h-9 w-9 place-items-center bg-ivory-50 text-wine-900 sm:hidden"><ArrowUpRight size={16}/></Link>
    </div>
    <div className="pt-3.5"><p className="text-[9px] uppercase tracking-[.15em] text-ink/45">{product.category} · {product.color}</p><Link href={`/products/${product.slug || product.id}`} className="mt-1 block font-display text-[19px] leading-tight text-wine-950 transition hover:text-wine-700 sm:text-[21px]">{product.name}</Link><div className="mt-2 flex items-center gap-2 text-xs"><span className="font-semibold text-wine-900">{formatPrice(product.price)}</span>{product.originalPrice && <span className="text-ink/40 line-through">{formatPrice(product.originalPrice)}</span>}</div></div>
  </motion.article>;
}
