"use client";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { Search, Heart, ShoppingBag, Menu, X, UserRound } from "lucide-react";
import { useStore } from "@/components/store-provider";
import { useStoreCategories } from "@/lib/catalogue-client";

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false); const [searchOpen, setSearchOpen] = useState(false); const [query, setQuery] = useState(""); const { bagCount, wishlist } = useStore(); const { categories } = useStoreCategories();
  const nav = [...categories.map(category => ({ label: category.name, href: `/collections/${category.slug}` })), { label: "New arrivals", href: "/collections/new-arrivals" }, { label: "About us", href: "/our-story" }];
  return <>
    <div className="bg-rani px-4 py-2 text-center text-[10px] font-bold tracking-[.16em] text-white sm:text-[11px]">SAAWARIYA · INDIAN OCCASIONWEAR FOR MOMENTS THAT MATTER</div>
    <header className="sticky top-0 z-40 border-b border-wine-900/10 bg-ivory-50/95 backdrop-blur-md">
      <div className="mx-auto grid min-h-[76px] max-w-[1440px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center px-4 sm:px-7 lg:grid-rows-[76px_auto] lg:px-12 lg:pb-3">
        <button aria-label="Open navigation" onClick={() => setMenuOpen(true)} className="col-start-1 row-start-1 justify-self-start rounded-full p-2 text-wine-900 transition hover:bg-ivory-100 lg:hidden"><Menu size={21}/></button>
        <nav className="hidden items-center gap-5 lg:col-span-3 lg:row-start-2 lg:flex lg:flex-wrap lg:justify-center lg:gap-x-5 lg:gap-y-2">{nav.map((item) => <Link key={item.label} href={item.href} className="text-[10px] font-semibold uppercase tracking-[.12em] text-ink/75 transition hover:text-wine-700">{item.label}</Link>)}</nav>
        <Link href="/" className="col-start-2 row-start-1 justify-self-center text-center" aria-label="Saawariya home">
          <Image
            src="/images/brand/saawariya-logo.png"
            alt="Saawariya"
            width={300}
            height={240}
            priority
            className="mx-auto h-[54px] w-[68px] object-contain sm:h-[62px] sm:w-[79px]"
          />
        </Link>
        <div className="col-start-3 row-start-1 ml-auto flex items-center gap-0 sm:gap-3 xl:ml-auto">
          <button aria-label="Search products" onClick={() => setSearchOpen(!searchOpen)} className="rounded-full p-2 transition hover:bg-ivory-100 sm:p-2.5"><Search size={19} strokeWidth={1.5}/></button>
          <Link href="/account" aria-label="My account" className="rounded-full p-2 transition hover:bg-ivory-100 sm:p-2.5"><UserRound size={19} strokeWidth={1.5}/></Link>
          <Link href="/wishlist" aria-label="Wishlist" className="relative rounded-full p-2.5 transition hover:bg-ivory-100"><Heart size={19} strokeWidth={1.5}/>{wishlist.length > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-wine-800 px-1 text-[9px] text-white">{wishlist.length}</span>}</Link>
          <Link href="/cart" aria-label="Shopping bag" className="relative rounded-full p-2.5 transition hover:bg-ivory-100"><ShoppingBag size={19} strokeWidth={1.5}/>{bagCount > 0 && <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-gold-400 px-1 text-[9px] text-wine-950">{bagCount}</span>}</Link>
        </div>
      </div>
      {searchOpen && <form action="/search" className="border-t border-wine-900/10 px-4 py-3"><div className="mx-auto flex max-w-3xl items-center gap-3"><Search size={18} className="text-wine-800"/><input autoFocus name="q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search sarees, lehengas, little moments…" className="w-full bg-transparent py-2 text-sm outline-none placeholder:text-ink/40"/><button className="text-xs font-semibold uppercase tracking-widest text-wine-800">Search</button></div></form>}
    </header>
    {menuOpen && <div className="fixed inset-0 z-50 bg-wine-950/35 lg:hidden" onClick={() => setMenuOpen(false)}><aside className="h-full w-[min(86%,360px)] bg-ivory-50 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}><div className="mb-10 flex items-center justify-between"><Image src="/images/brand/saawariya-logo.png" alt="Saawariya" width={300} height={240} className="h-[55px] w-[70px] object-contain"/><button aria-label="Close menu" onClick={() => setMenuOpen(false)} className="rounded-full p-2 hover:bg-ivory-100"><X/></button></div><nav className="flex flex-col">{nav.map((item, i) => <Link key={item.label} href={item.href} onClick={() => setMenuOpen(false)} className="border-b border-wine-900/10 py-4 font-display text-2xl text-wine-900">0{i+1} <span className="ml-3">{item.label}</span></Link>)}</nav><p className="mt-8 text-xs leading-6 text-ink/55">For celebrations and the moments that stay with you.</p></aside></div>}
  </>;
}
