"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowDownRight, ArrowRight, ArrowUpRight, ImageOff } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ProductCard } from "@/components/product-card";
import { CatalogueImage } from "@/components/catalogue-image";
import { APPROVED_CATEGORY_SLUGS, useCatalogue } from "@/lib/catalogue-client";

function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center border border-wine-900/15 bg-ivory-50 px-6 py-10 text-center">
      <ImageOff size={22} strokeWidth={1.3} className="mb-4 text-gold-500" aria-hidden="true" />
      <h3 className="font-display text-2xl text-wine-900">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-6 text-ink/65">{description}</p>
    </div>
  );
}

export function HomePage() {
  const { categories, products, loading, error } = useCatalogue();
  const newArrivals = products.filter(product => product.badge === "New arrival");
  const featuredProducts = products.filter(product => product.isFeatured === true);
  const lehengaSlug = APPROVED_CATEGORY_SLUGS.celebrityInspiredLehenga;
  const lehengaCategory = categories.find(category => category.slug === lehengaSlug);
  const lehengaProducts = products.filter(product => product.categorySlug === lehengaSlug);

  return (
    <main>
      <SiteHeader />

      <section className="relative isolate overflow-hidden bg-ivory-50">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full border border-gold-400/20 sm:h-96 sm:w-96" aria-hidden="true" />
        <div className="relative mx-auto grid min-h-[620px] max-w-[1440px] items-center gap-9 px-5 py-12 sm:px-8 sm:py-16 lg:min-h-[min(760px,calc(100vh-110px))] lg:grid-cols-[.8fr_1.2fr] lg:gap-14 lg:px-12 lg:py-20">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10"
          >
            <p className="mb-6 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[.24em] text-rani sm:text-xs">
              <span className="h-px w-8 bg-gold-500" aria-hidden="true" />
              Saawariya · Occasionwear for your story
            </p>
            <h1 className="font-display text-[clamp(3.3rem,6.6vw,6.8rem)] leading-[.88] tracking-[-.04em] text-wine-950">
              Dress for the
              <br />
              moments that
              <br />
              <em className="font-normal text-wine-700">stay.</em>
            </h1>
            <p className="mt-7 max-w-[410px] text-sm leading-7 text-ink/70 sm:text-base">
              Indian occasionwear for celebrations, reunions and the moments you carry with you.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <Link
                href="#collections"
                className="group inline-flex items-center gap-4 bg-wine-950 px-6 py-4 text-[10px] font-semibold uppercase tracking-[.17em] text-ivory-50 transition hover:bg-wine-800"
              >
                Shop our collections
                <ArrowRight size={15} className="transition group-hover:translate-x-1" />
              </Link>
              <Link
                href="/collections"
                className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.17em] text-wine-900 transition hover:text-wine-700"
              >
                View all pieces
                <ArrowDownRight size={15} />
              </Link>
            </div>
          </motion.div>

          <motion.figure
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.12 }}
            className="m-0 min-w-0"
          >
            <div className="relative aspect-[3/2] w-full overflow-hidden rounded-sm border border-gold-400/40 bg-ivory-100 shadow-soft">
              <CatalogueImage
                src="/images/campaigns/saawariya-editorial-preview.png"
                alt="Temporary campaign placeholder collage of Indian ethnic fashion editorial looks; not product photography"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 60vw"
                className="object-cover object-[center_45%] sm:object-center"
              />
            </div>
            <figcaption className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9px] font-semibold uppercase tracking-[.14em] text-wine-800 sm:text-[10px]">
              <span className="h-1.5 w-1.5 rounded-full bg-gold-500" aria-hidden="true" />
              Temporary campaign placeholder · not product photography
            </figcaption>
          </motion.figure>
        </div>
      </section>

      <section id="collections" className="scroll-mt-24 border-y border-wine-900/10 bg-ivory-100/60">
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 sm:py-20 lg:px-12 lg:py-24">
          <div className="mb-8 flex items-end justify-between gap-4 sm:mb-10">
            <div>
              <p className="mb-3 text-[9px] font-semibold uppercase tracking-[.23em] text-rani">The Saawariya wardrobe</p>
              <h2 className="font-display text-4xl leading-none tracking-tight text-wine-950 sm:text-5xl lg:text-6xl">Shop Our Collections</h2>
            </div>
            <Link href="/collections" className="inline-flex shrink-0 items-center gap-2 border-b border-wine-900/25 pb-1 text-[9px] font-semibold uppercase tracking-[.14em] text-wine-800 sm:text-[10px]">
              All pieces <ArrowUpRight size={15} />
            </Link>
          </div>

          {loading ? (
            <p role="status" className="py-12 text-center text-sm text-ink/65">Loading collections…</p>
          ) : error ? (
            <p role="alert" className="py-12 text-center text-sm text-wine-900">Collections are currently unavailable.</p>
          ) : categories.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5">
              {categories.map((category, index) => {
                const categoryProducts = products.filter(product => product.categorySlug === category.slug);
                const representativeImage = category.image || categoryProducts.find(product => product.image)?.image || "";

                return (
                  <motion.article
                    key={category.slug}
                    data-category-slug={category.slug}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.5, delay: index * 0.06 }}
                    className="group min-w-0"
                  >
                    <Link href={`/collections/${category.slug}`} className="block" aria-label={`Explore ${category.name}`}>
                      <div className="relative aspect-[4/5] overflow-hidden border border-gold-500/35 bg-ivory-50 p-1 transition-colors group-hover:bg-ivory-200">
                        {representativeImage ? (
                          <>
                            <CatalogueImage
                              src={representativeImage}
                              alt={category.imageAlt}
                              fill
                              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                              className="object-cover object-center transition duration-700 group-hover:scale-[1.02]"
                            />
                            <div className="absolute inset-1 bg-gradient-to-t from-wine-950/75 via-transparent to-wine-950/5" />
                            <div className="absolute bottom-4 left-4 right-4 text-white sm:bottom-6 sm:left-6">
                              {category.subtitle && (
                                <p className="mb-1 text-[8px] uppercase tracking-[.18em] text-gold-300 sm:text-[9px]">{category.subtitle}</p>
                              )}
                              <h3 className="font-display text-xl leading-tight text-white sm:text-2xl">{category.name}</h3>
                              {!categoryProducts.length && (
                                <p className="mt-2 text-[9px] text-white/85">No pieces available yet</p>
                              )}
                              <span className="mt-3 inline-flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[.15em] text-gold-300">
                                Explore collection <ArrowUpRight size={13} />
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="flex h-full flex-col justify-between border border-wine-900/10 bg-ivory-100 p-4 sm:p-6">
                            <div className="flex items-center gap-3 text-[8px] font-semibold uppercase tracking-[.2em] text-wine-800">
                              <span>Collection</span>
                              <span className="h-px flex-1 bg-gold-500/40" />
                              <span className="text-wine-800">{String(index + 1).padStart(2, "0")}</span>
                            </div>
                            <div>
                              <h3 className="font-display text-xl leading-tight text-wine-950 sm:text-2xl">{category.name}</h3>
                              <p className="mt-3 text-[10px] leading-5 text-ink/65">
                                {categoryProducts.length ? "Collection imagery is not available." : "No products or imagery are available."}
                              </p>
                              <span className="mt-4 inline-flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[.15em] text-wine-800">
                                Explore collection <ArrowUpRight size={13} />
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </Link>
                  </motion.article>
                );
              })}
            </div>
          ) : (
            <EmptyState title="Collections are being prepared" description="Approved collection records are not currently available from the catalogue." />
          )}
        </div>
      </section>

      <section id="new-arrivals" className="scroll-mt-24 mx-auto max-w-[1440px] px-5 py-16 sm:px-8 sm:py-20 lg:px-12 lg:py-24">
        <div className="mb-8 flex items-end justify-between gap-4 sm:mb-10">
          <div>
            <p className="mb-3 text-[9px] font-semibold uppercase tracking-[.23em] text-rani">Just added to the catalogue</p>
            <h2 className="font-display text-4xl leading-none tracking-tight text-wine-950 sm:text-5xl lg:text-6xl">New Arrivals</h2>
          </div>
          {!loading && !error && newArrivals.length > 0 && (
            <Link href="/collections/new-arrivals" className="inline-flex shrink-0 items-center gap-2 border-b border-wine-900/25 pb-1 text-[9px] font-semibold uppercase tracking-[.14em] text-wine-800 sm:text-[10px]">
              View all <ArrowUpRight size={15} />
            </Link>
          )}
        </div>
        {loading ? (
          <p role="status" className="py-12 text-center text-sm text-ink/65">Loading new arrivals…</p>
        ) : error ? (
          <p role="alert" className="py-12 text-center text-sm text-wine-900">New arrivals are currently unavailable.</p>
        ) : newArrivals.length ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6">
            {newArrivals.slice(0, 4).map((product, index) => <ProductCard key={product.id} product={product} index={index} />)}
          </div>
        ) : (
          <EmptyState title="No new arrivals listed" description="No products are currently marked as new arrivals in the catalogue." />
        )}
      </section>

      <section id="featured-edit" className="border-y border-wine-900/10 bg-ivory-100/60">
        <div className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 sm:py-20 lg:px-12 lg:py-24">
          <div className="mb-8 flex items-end justify-between gap-4 sm:mb-10">
            <div>
              <p className="mb-3 text-[9px] font-semibold uppercase tracking-[.23em] text-rani">Selected in the catalogue</p>
              <h2 className="font-display text-4xl leading-none tracking-tight text-wine-950 sm:text-5xl lg:text-6xl">Featured Edit</h2>
            </div>
            <Link href="/collections/bestsellers" className="inline-flex shrink-0 items-center gap-2 border-b border-wine-900/25 pb-1 text-[9px] font-semibold uppercase tracking-[.14em] text-wine-800 sm:text-[10px]">
              Shop featured pieces <ArrowUpRight size={15} />
            </Link>
          </div>
          {loading ? (
            <p role="status" className="py-12 text-center text-sm text-ink/65">Loading featured pieces…</p>
          ) : error ? (
            <p role="alert" className="py-12 text-center text-sm text-wine-900">Featured pieces are currently unavailable.</p>
          ) : featuredProducts.length ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 lg:gap-x-6">
              {featuredProducts.slice(0, 4).map((product, index) => <ProductCard key={product.id} product={product} index={index} />)}
            </div>
          ) : (
            <EmptyState title="No featured pieces yet" description="The catalogue does not currently have products marked as featured." />
          )}
        </div>
      </section>

      <section id="main-character" className="scroll-mt-24 bg-wine-950 text-ivory-50">
        <div className="mx-auto grid max-w-[1440px] gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[.8fr_1.2fr] lg:items-center lg:gap-16 lg:px-12 lg:py-24">
          <div className="relative">
            <p className="mb-4 text-[9px] font-semibold uppercase tracking-[.24em] text-gold-300">Celebrity Inspired Lehenga</p>
            <h2 className="font-display text-5xl leading-[.92] tracking-tight text-ivory-50 sm:text-6xl lg:text-7xl">
              Main Character
              <br />
              <em className="font-normal text-gold-300">Lehenga.</em>
            </h2>
            <p className="mt-6 max-w-lg text-sm leading-7 text-ivory-50/75">
              Explore the Main Character Lehenga edit from the Celebrity Inspired Lehenga collection.
            </p>
            {lehengaCategory && (
              <Link
                href={`/collections/${lehengaCategory.slug}`}
                className="group mt-8 inline-flex items-center gap-3 border-b border-gold-300/60 pb-2 text-[10px] font-semibold uppercase tracking-[.17em] text-gold-300"
              >
                Explore Celebrity Inspired Lehenga
                <ArrowRight size={15} className="transition group-hover:translate-x-1" />
              </Link>
            )}
            <span className="pointer-events-none absolute -right-2 top-0 hidden h-28 w-28 border border-gold-300/20 lg:block" aria-hidden="true" />
          </div>

          <div>
            {loading ? (
              <p role="status" className="py-12 text-center text-sm text-ivory-50/70">Loading the lehenga edit…</p>
            ) : error ? (
              <p role="alert" className="border border-ivory-50/20 px-5 py-8 text-center text-sm text-ivory-50/80">The collection is currently unavailable.</p>
            ) : lehengaProducts.length ? (
              <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5">
                {lehengaProducts.slice(0, 2).map((product, index) => <ProductCard key={product.id} product={product} index={index} />)}
              </div>
            ) : (
              <div className="border border-ivory-50/20 bg-wine-900/50 px-5 py-10 text-center sm:px-8">
                <p className="font-display text-2xl text-ivory-50">
                  {lehengaCategory ? "No pieces are currently assigned." : "The category is not available."}
                </p>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-ivory-50/70">
                  {lehengaCategory
                    ? "No products are currently assigned to Celebrity Inspired Lehenga."
                    : "The approved category record is not currently available in the catalogue."}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      <section id="our-story" className="bg-ivory-100">
        <div className="mx-auto grid max-w-[1440px] items-center gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[.95fr_1.05fr] lg:gap-20 lg:px-16 lg:py-24">
          <div className="relative mx-auto w-full max-w-[540px]">
            <div className="absolute -left-3 -top-3 h-24 w-24 border-l border-t border-gold-500/60 sm:-left-5 sm:-top-5 sm:h-32 sm:w-32" />
            <div className="relative aspect-[4/5] overflow-hidden">
              <CatalogueImage
                src="https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?auto=format&fit=crop&w=1000&q=85"
                alt="Textured Indian textile with delicate detailing"
                fill
                sizes="(max-width: 1024px) 100vw, 45vw"
                className="object-cover"
              />
            </div>
            <div className="absolute -bottom-5 -right-3 bg-ivory-50 px-5 py-4 shadow-soft sm:-right-6 sm:px-7">
              <span className="font-display text-2xl italic text-wine-900">Made to be kept.</span>
            </div>
          </div>
          <div className="py-4 lg:py-10">
            <p className="mb-4 text-[9px] font-semibold uppercase tracking-[.24em] text-rani">The Saawariya feeling</p>
            <h2 className="max-w-xl font-display text-5xl leading-[.98] tracking-tight text-wine-950 sm:text-6xl lg:text-7xl">
              Indian fashion, <em className="font-normal text-rani">considered for you.</em>
            </h2>
            <p className="mt-6 max-w-lg text-sm leading-7 text-ink/70">
              Saawariya is an Indian clothing brand offering sarees, lehengas, dresses, bridal collections and silk collections.
            </p>
            <p className="mt-3 max-w-lg text-sm leading-7 text-ink/70">
              The catalogue brings Indian occasionwear and ethnic fashion together in a contemporary edit.
            </p>
            <Link href="/our-story" className="group mt-8 inline-flex items-center gap-3 border-b border-wine-900/35 pb-2 text-[10px] font-semibold uppercase tracking-[.17em] text-wine-900">
              Meet our story <ArrowRight size={15} className="transition group-hover:translate-x-1" />
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-wine-950 text-ivory-50">
        <div className="mx-auto grid max-w-[1440px] gap-px bg-gold-300/20 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-2 lg:px-12 lg:py-24">
          <article className="bg-wine-950 px-6 py-10 sm:px-10 lg:pr-16">
            <p className="mb-4 text-[9px] font-bold uppercase tracking-[.24em] text-gold-300">Quality assurance</p>
            <h2 className="font-display text-4xl leading-tight text-ivory-50 sm:text-5xl">Checked twice before dispatch.</h2>
            <p className="mt-5 max-w-md text-sm leading-7 text-ivory-50/70">Every product is checked twice before it leaves Saawariya.</p>
          </article>
          <article className="bg-wine-950 px-6 py-10 sm:px-10 lg:pl-16">
            <p className="mb-4 text-[9px] font-bold uppercase tracking-[.24em] text-gold-300">Saawariya, beyond borders</p>
            <h2 className="font-display text-4xl leading-tight text-ivory-50 sm:text-5xl">National and international orders.</h2>
            <p className="mt-5 max-w-md text-sm leading-7 text-ivory-50/70">Saawariya accepts orders across India and internationally. Available destinations and delivery details are confirmed as they are shared.</p>
            <Link href="/contact" className="mt-7 inline-flex items-center gap-3 border-b border-gold-300/70 pb-2 text-[10px] font-bold uppercase tracking-[.17em] text-gold-300">
              Contact Saawariya <ArrowRight size={15} />
            </Link>
          </article>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
