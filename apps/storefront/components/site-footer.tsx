"use client";
import Link from "next/link";
import Image from "next/image";
import { useStoreCategories } from "@/lib/catalogue-client";

export function SiteFooter() {
  const { categories } = useStoreCategories();
  return (
    <footer className="bg-wine-950 text-ivory-50">
      <div className="mx-auto max-w-[1440px] px-5 pb-8 pt-14 sm:px-8 lg:px-12 lg:pt-20">
        <div className="grid gap-10 border-b border-white/15 pb-12 sm:grid-cols-2 lg:grid-cols-[1.2fr_.8fr_.8fr_1fr]">
          <div>
            <Link href="/" className="inline-flex" aria-label="Saawariya home">
              <Image
                src="/images/brand/saawariya-logo.png"
                alt="Saawariya"
                width={300}
                height={240}
                className="h-[88px] w-[110px] object-contain"
              />
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-6 text-ivory-100/65">
              Indian clothing for celebrations, ceremonies and contemporary occasions.
            </p>
          </div>
          <div>
            <h2 className="mb-5 text-[10px] uppercase tracking-[.2em] text-gold-300">Explore</h2>
            <div className="flex flex-col gap-3 text-sm text-ivory-100/75">
              {categories.map(category => <Link key={category.slug} href={`/collections/${category.slug}`} className="hover:text-white">{category.name}</Link>)}
              <Link href="/collections/new-arrivals" className="hover:text-white">New arrivals</Link>
            </div>
          </div>
          <div>
            <h2 className="mb-5 text-[10px] uppercase tracking-[.2em] text-gold-300">Customer care</h2>
            <div className="flex flex-col gap-3 text-sm text-ivory-100/75">
              <Link href="/contact" className="hover:text-white">Contact us</Link>
              <Link href="/account" className="hover:text-white">My account</Link>
              <Link href="/orders" className="hover:text-white">My orders</Link>
              <Link href="/shipping" className="hover:text-white">Shipping policy</Link>
            </div>
          </div>
          <div>
            <h2 className="mb-5 text-[10px] uppercase tracking-[.2em] text-gold-300">Information</h2>
            <div className="flex flex-col gap-3 text-sm text-ivory-100/75">
              <Link href="/our-story" className="hover:text-white">About us</Link>
              <Link href="/returns-policy" className="hover:text-white">Returns policy</Link>
              <Link href="/cancellation-policy" className="hover:text-white">Cancellation policy</Link>
              <Link href="/refund-policy" className="hover:text-white">Refund policy</Link>
              <Link href="/privacy-policy" className="hover:text-white">Privacy policy</Link>
              <Link href="/terms-and-conditions" className="hover:text-white">Terms &amp; conditions</Link>
            </div>
          </div>
        </div>
        <div className="flex flex-col justify-between gap-3 pt-6 text-[10px] tracking-wide text-ivory-100/55 sm:flex-row">
          <span>© {new Date().getFullYear()} Saawariya</span>
          <span>Indian and ethnic clothing</span>
        </div>
      </div>
    </footer>
  );
}
