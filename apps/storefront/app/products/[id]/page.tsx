"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Heart,
  MapPin,
  Minus,
  Plus,
  Ruler,
  ShoppingBag,
  X,
  ZoomIn,
} from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ProductCard } from "@/components/product-card";
import { CatalogueImage } from "@/components/catalogue-image";
import { useStore } from "@/components/store-provider";
import { formatPrice, type ProductVariant } from "@/lib/products";
import { useCatalogue, useProductBySlug } from "@/lib/catalogue-client";

function availableUnits(variant: ProductVariant) {
  if (typeof variant.onHand !== "number" || !Number.isFinite(variant.onHand)) return undefined;
  const reserved = typeof variant.reserved === "number" ? variant.reserved : 0;
  return Math.max(0, variant.onHand - reserved);
}

function isSelectable(variant: ProductVariant) {
  return availableUnits(variant) !== 0;
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group border-b border-wine-900/10">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-sm font-medium text-wine-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-wine-700">
        <span>{title}</span>
        <span className="font-display text-2xl leading-none text-gold-500 transition group-open:rotate-45" aria-hidden="true">+</span>
      </summary>
      <div className="pb-5 text-sm leading-7 text-ink/70">{children}</div>
    </details>
  );
}

export default function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { product, loading, error } = useProductBySlug(id);
  const { products: catalogueProducts, loading: catalogueLoading, error: catalogueError } = useCatalogue();
  const { addToBag, cart, wishlist, toggleWishlist } = useStore();
  const [selectedVariantId, setSelectedVariantId] = useState<string>();
  const [quantity, setQuantity] = useState(1);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [cartNotice, setCartNotice] = useState("");
  const sizeGuideRef = useRef<HTMLDialogElement>(null);
  const zoomRef = useRef<HTMLDialogElement>(null);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!product) return;
    const variants = product.variants ?? [];
    const firstAvailable = variants.find(isSelectable) ?? variants[0];
    setSelectedVariantId(firstAvailable?.id);
    setActiveImageIndex(0);
    setQuantity(1);
    setCartNotice("");
  }, [product]);

  useEffect(() => {
    const dialog = sizeGuideRef.current;
    if (!dialog) return;
    if (sizeGuideOpen && !dialog.open) dialog.showModal();
    if (!sizeGuideOpen && dialog.open) dialog.close();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [sizeGuideOpen]);

  useEffect(() => {
    const dialog = zoomRef.current;
    if (!dialog) return;
    if (zoomOpen && !dialog.open) dialog.showModal();
    if (!zoomOpen && dialog.open) dialog.close();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [zoomOpen]);

  const variants = product?.variants ?? [];
  const selectedVariant = variants.find(variant => variant.id === selectedVariantId);
  const sizeOptions = Array.from(new Set(variants.map(variant => variant.size?.trim()).filter((value): value is string => Boolean(value))));
  const colorOptions = Array.from(new Set(variants.map(variant => variant.color?.trim()).filter((value): value is string => Boolean(value))));
  const galleryImages = product
    ? (product.media ?? [])
      .filter(media => media.url && (media.kind === undefined || media.kind === "IMAGE"))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map(media => ({ url: media.url, alt: media.alt || product.name }))
    : [];
  if (product && galleryImages.length === 0 && product.image) {
    galleryImages.push({ url: product.image, alt: product.name });
  }
  const safeImageIndex = Math.min(activeImageIndex, Math.max(galleryImages.length - 1, 0));
  const activeImage = galleryImages[safeImageIndex];
  const currentPrice = selectedVariant?.price ?? product?.price ?? 0;
  const compareAtPrice = product?.originalPrice && product.originalPrice > currentPrice
    ? product.originalPrice
    : undefined;
  const selectedAvailability = selectedVariant ? availableUnits(selectedVariant) : undefined;
  const liked = product ? wishlist.includes(product.id) : false;
  const relatedProducts = product?.categorySlug
    ? catalogueProducts.filter(candidate =>
      candidate.id !== product.id && candidate.categorySlug === product.categorySlug,
    ).slice(0, 4)
    : [];

  function showImage(index: number) {
    if (galleryImages.length === 0) return;
    setActiveImageIndex((index + galleryImages.length) % galleryImages.length);
  }

  function chooseSize(size: string) {
    const matching = variants.filter(variant => variant.size === size);
    const sameColor = matching.find(variant =>
      (variant.color ?? "") === (selectedVariant?.color ?? "") && isSelectable(variant),
    );
    const next = sameColor ?? matching.find(isSelectable) ?? matching[0];
    if (next) {
      setSelectedVariantId(next.id);
      setQuantity(1);
      setCartNotice("");
    }
  }

  function chooseColor(color: string) {
    const matching = variants.filter(variant => variant.color === color);
    const sameSize = matching.find(variant =>
      (variant.size ?? "") === (selectedVariant?.size ?? "") && isSelectable(variant),
    );
    const next = sameSize ?? matching.find(isSelectable) ?? matching[0];
    if (next) {
      setSelectedVariantId(next.id);
      setQuantity(1);
      setCartNotice("");
    }
  }

  function addSelectedProduct(buyNow = false) {
    if (!product || !selectedVariant) {
      setCartNotice("No active product option is available to add.");
      return;
    }
    if (selectedAvailability === 0) {
      setCartNotice("This option is currently out of stock.");
      return;
    }
    const cartKey = `${product.id}:${selectedVariant.id}`;
    const existingQuantity = cart.find(item => item.key === cartKey)?.quantity ?? 0;
    if (selectedAvailability !== undefined && existingQuantity + quantity > selectedAvailability) {
      setCartNotice("The selected quantity exceeds currently available stock.");
      return;
    }
    if (existingQuantity + quantity > 20) {
      setCartNotice("A maximum of 20 units of this option can be held in one bag line.");
      return;
    }

    addToBag({
      ...product,
      variantId: selectedVariant.id,
      price: currentPrice,
      color: selectedVariant.color || product.color,
    }, quantity);

    if (buyNow) {
      router.push("/checkout");
      return;
    }
    setCartNotice("Added to your bag. Stock is checked again by the server before checkout.");
  }

  if (loading && !product) {
    return (
      <main>
        <SiteHeader />
        <div role="status" aria-live="polite" className="mx-auto max-w-[1300px] px-5 py-32 text-center text-sm text-ink/60">
          Finding this piece…
        </div>
        <SiteFooter />
      </main>
    );
  }

  if (!product) {
    return (
      <main>
        <SiteHeader />
        <div className="mx-auto max-w-[1300px] px-5 py-32 text-center">
          <h1 className="font-display text-4xl text-wine-950">
            {error ? "The catalogue could not be reached." : "This piece could not be found."}
          </h1>
          <p className="mt-3 text-sm text-ink/60">
            {error ? "Please try again when the catalogue is available." : "This product is not currently available."}
          </p>
          <Link href="/collections" className="mt-6 inline-flex items-center gap-2 text-sm text-wine-900 underline underline-offset-4">
            <ArrowLeft size={15} aria-hidden="true" /> Explore collections
          </Link>
        </div>
        <SiteFooter />
      </main>
    );
  }

  const categoryHref = product.categorySlug ? `/collections/${product.categorySlug}` : "/collections";
  const availabilityText = !selectedVariant
    ? "No active product option is currently listed."
    : selectedAvailability === undefined
      ? "Stock availability will be confirmed at checkout."
      : selectedAvailability > 0
        ? "In stock"
        : "Out of stock";
  const selectedCartKey = `${product.id}:${selectedVariant?.id ?? ""}`;
  const existingQuantity = cart.find(item => item.key === selectedCartKey)?.quantity ?? 0;
  const maxQuantity = Math.min(
    5,
    Math.max(0, 20 - existingQuantity),
    selectedAvailability === undefined ? 5 : Math.max(0, selectedAvailability - existingQuantity),
  );
  const canPurchase = Boolean(selectedVariant) && selectedAvailability !== 0 && quantity <= maxQuantity;

  return (
    <main>
      <SiteHeader />
      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-8 sm:py-9 lg:px-12">
        <Link href={categoryHref} className="mb-6 inline-flex items-center gap-2 text-[10px] font-medium uppercase tracking-[.16em] text-ink/60 transition hover:text-wine-900">
          <ArrowLeft size={14} aria-hidden="true" /> Back to {product.category}
        </Link>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(360px,.92fr)] lg:gap-14">
          <section aria-label={`${product.name} image gallery`} className="min-w-0">
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              {galleryImages.length > 1 && (
                <div role="group" aria-label="Product image thumbnails" className="flex gap-2 overflow-x-auto sm:w-[76px] sm:shrink-0 sm:flex-col sm:overflow-x-visible">
                  {galleryImages.map((image, index) => (
                    <button
                      key={`${image.url}-${index}`}
                      type="button"
                      aria-label={`Show image ${index + 1} of ${galleryImages.length}`}
                      aria-pressed={safeImageIndex === index}
                      onClick={() => showImage(index)}
                      className={`relative aspect-[4/5] w-[62px] shrink-0 overflow-hidden border sm:w-full ${safeImageIndex === index ? "border-wine-800" : "border-wine-900/15 hover:border-wine-900/50"}`}
                    >
                      <CatalogueImage src={image.url} alt="" fill sizes="76px" className="object-cover" />
                    </button>
                  ))}
                </div>
              )}

              <div
                className="relative min-w-0 flex-1 touch-pan-y overflow-hidden bg-ivory-100"
                onTouchStart={event => { touchStartX.current = event.touches[0]?.clientX ?? null; }}
                onTouchEnd={event => {
                  const start = touchStartX.current;
                  const end = event.changedTouches[0]?.clientX;
                  touchStartX.current = null;
                  if (start === null || end === undefined || Math.abs(start - end) < 48) return;
                  showImage(activeImageIndex + (start > end ? 1 : -1));
                }}
              >
                <div className="relative aspect-[4/5] w-full">
                  <button
                    type="button"
                    disabled={!activeImage}
                    onClick={() => setZoomOpen(true)}
                    aria-label={`Zoom image of ${product.name}`}
                    className="absolute inset-0 z-[1] w-full cursor-zoom-in disabled:cursor-default"
                  >
                    <CatalogueImage
                      src={activeImage?.url}
                      alt={activeImage?.alt || product.name}
                      fill
                      priority
                      sizes="(max-width: 1024px) 100vw, 58vw"
                      className="object-cover"
                      fallbackClassName="text-wine-900/40"
                    />
                  </button>
                  {galleryImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous product image"
                        onClick={() => showImage(activeImageIndex - 1)}
                        className="absolute left-3 top-1/2 z-[2] grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-ivory-50/90 text-wine-900 shadow-sm transition hover:bg-white"
                      >
                        <ChevronLeft size={20} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next product image"
                        onClick={() => showImage(activeImageIndex + 1)}
                        className="absolute right-3 top-1/2 z-[2] grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-ivory-50/90 text-wine-900 shadow-sm transition hover:bg-white"
                      >
                        <ChevronRight size={20} aria-hidden="true" />
                      </button>
                    </>
                  )}
                  {activeImage && (
                    <span className="pointer-events-none absolute bottom-3 right-3 z-[2] grid h-9 w-9 place-items-center rounded-full bg-ivory-50/90 text-wine-900" aria-hidden="true">
                      <ZoomIn size={17} />
                    </span>
                  )}
                </div>
                {galleryImages.length > 1 && (
                  <p className="sr-only" aria-live="polite">Image {safeImageIndex + 1} of {galleryImages.length}</p>
                )}
              </div>
            </div>
            {galleryImages.length > 1 && (
              <p className="mt-2 text-right text-[10px] text-ink/50 sm:hidden">Swipe to view more images</p>
            )}
          </section>

          <section className="min-w-0 lg:py-4">
            <Link href={categoryHref} className="text-[9px] font-semibold uppercase tracking-[.22em] text-gold-500 hover:text-wine-800">
              {product.category}
            </Link>
            <h1 className="mt-3 font-display text-[2.65rem] leading-[.98] tracking-[-.02em] text-wine-950 sm:text-5xl">
              {product.name}
            </h1>
            <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-lg font-semibold text-wine-900">{formatPrice(currentPrice)}</span>
              {compareAtPrice && (
                <span className="text-sm text-ink/45 line-through">{formatPrice(compareAtPrice)}</span>
              )}
            </div>
            <p className="mt-5 max-w-xl text-sm leading-7 text-ink/70">
              {product.shortDescription || product.description}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-wine-900/10 py-4 text-xs">
              <span className={`inline-flex items-center gap-2 ${selectedAvailability === 0 ? "text-wine-800" : "text-ink/70"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${selectedAvailability === 0 ? "bg-wine-700" : "bg-gold-500"}`} aria-hidden="true" />
                {availabilityText}
              </span>
              {selectedVariant?.sku && (
                <span className="text-ink/55">SKU: {selectedVariant.sku}</span>
              )}
            </div>

            {sizeOptions.length > 0 && (
              <div className="mt-6">
                <div className="mb-3 flex items-center justify-between gap-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-wine-900">Size</p>
                  <button
                    type="button"
                    onClick={() => setSizeGuideOpen(true)}
                    className="inline-flex items-center gap-1.5 text-[10px] text-ink/65 underline underline-offset-4 transition hover:text-wine-900"
                  >
                    <Ruler size={13} aria-hidden="true" /> Size guide
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {sizeOptions.map(size => {
                    const matchingVariants = variants.filter(variant => variant.size === size);
                    const unavailable = !matchingVariants.some(isSelectable);
                    const selected = selectedVariant?.size === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        disabled={unavailable}
                        aria-label={`Size ${size}${unavailable ? ", unavailable" : ""}`}
                        aria-pressed={selected}
                        onClick={() => chooseSize(size)}
                        className={`min-h-11 min-w-14 border px-3 text-xs transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine-700 disabled:cursor-not-allowed disabled:opacity-40 ${selected ? "border-wine-900 bg-wine-900 text-ivory-50" : "border-wine-900/20 text-wine-900 hover:border-wine-900"}`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {colorOptions.length > 0 && (
              <div className="mt-6">
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-[.16em] text-wine-900">Colour</p>
                <div className="flex flex-wrap gap-2">
                  {colorOptions.map(color => {
                    const matchingVariants = variants.filter(variant => variant.color === color);
                    const unavailable = !matchingVariants.some(isSelectable);
                    const selected = selectedVariant?.color === color;
                    return (
                      <button
                        key={color}
                        type="button"
                        disabled={unavailable}
                        aria-pressed={selected}
                        onClick={() => chooseColor(color)}
                        className={`min-h-11 border px-4 text-xs transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine-700 disabled:cursor-not-allowed disabled:opacity-40 ${selected ? "border-wine-900 bg-wine-900 text-ivory-50" : "border-wine-900/20 text-wine-900 hover:border-wine-900"}`}
                      >
                        {color}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {variants.length === 0 && (
              <p role="status" className="mt-6 border border-wine-900/10 bg-ivory-100/60 p-4 text-sm text-ink/65">
                No active size or colour options are currently listed for this piece.
              </p>
            )}

            <div className="mt-7 flex flex-wrap gap-3">
              <div className="flex h-12 items-center border border-wine-900/20" aria-label="Quantity">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={quantity <= 1}
                  onClick={() => setQuantity(value => Math.max(1, value - 1))}
                  className="grid h-full w-11 place-items-center text-wine-900 disabled:opacity-35"
                >
                  <Minus size={14} aria-hidden="true" />
                </button>
                <span aria-live="polite" className="min-w-7 text-center text-xs">{quantity}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={quantity >= maxQuantity}
                  onClick={() => setQuantity(value => Math.min(maxQuantity, value + 1))}
                  className="grid h-full w-11 place-items-center text-wine-900 disabled:opacity-35"
                >
                  <Plus size={14} aria-hidden="true" />
                </button>
              </div>
              <button
                type="button"
                disabled={!canPurchase}
                onClick={() => addSelectedProduct()}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 bg-wine-900 px-4 text-[10px] font-semibold uppercase tracking-[.14em] text-ivory-50 transition hover:bg-wine-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine-700 disabled:cursor-not-allowed disabled:bg-ink/30"
              >
                <ShoppingBag size={15} aria-hidden="true" /> Add to bag
              </button>
              <button
                type="button"
                disabled={!canPurchase}
                onClick={() => addSelectedProduct(true)}
                className="flex min-h-12 w-full items-center justify-center gap-2 border border-wine-900 px-4 text-[10px] font-semibold uppercase tracking-[.14em] text-wine-900 transition hover:bg-wine-900 hover:text-ivory-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine-700 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:flex-1"
              >
                Buy now <ArrowRight size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={liked ? "Remove from wishlist" : "Add to wishlist"}
                aria-pressed={liked}
                onClick={() => toggleWishlist(product.id)}
                className={`grid h-12 w-12 place-items-center border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wine-700 ${liked ? "border-wine-900 bg-wine-900 text-ivory-50" : "border-wine-900/20 text-wine-900 hover:border-wine-900"}`}
              >
                <Heart size={17} fill={liked ? "currentColor" : "none"} aria-hidden="true" />
              </button>
            </div>
            {cartNotice && <p role="status" aria-live="polite" className="mt-3 text-xs leading-5 text-wine-800">{cartNotice}</p>}

            <div className="mt-7 flex gap-3 border border-wine-900/10 bg-ivory-100/60 p-4">
              <MapPin size={17} className="mt-0.5 shrink-0 text-gold-500" aria-hidden="true" />
              <div>
                <h2 className="text-[10px] font-semibold uppercase tracking-[.15em] text-wine-900">Delivery information</h2>
                <p className="mt-1 text-xs leading-5 text-ink/65">
                  Delivery details are confirmed during checkout. A postcode-based delivery estimate is not available here.
                </p>
              </div>
            </div>

            <div className="mt-7">
              <DetailSection title="Description">
                <p>{product.description || "A detailed description has not been provided for this piece yet."}</p>
              </DetailSection>
              <DetailSection title="Fabric and material">
                <p>Fabric and material details have not been provided for this piece yet.</p>
              </DetailSection>
              <DetailSection title="Care instructions">
                <p>Care instructions have not been provided for this piece yet.</p>
              </DetailSection>
              <DetailSection title="Shipping and returns">
                <p>Shipping timelines and return eligibility have not been provided for this piece. Delivery details will be confirmed during checkout.</p>
              </DetailSection>
            </div>

            <section className="mt-6 border border-wine-900/10 p-4" aria-labelledby="whatsapp-enquiry-title">
              <h2 id="whatsapp-enquiry-title" className="text-[10px] font-semibold uppercase tracking-[.15em] text-wine-900">
                Product enquiry
              </h2>
              <p className="mt-2 text-xs leading-5 text-ink/65">
                WhatsApp enquiries are unavailable until Saawariya provides a verified business number.
              </p>
            </section>
          </section>
        </div>
      </div>

      <section className="border-t border-wine-900/10 bg-ivory-100/50">
        <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-8 sm:py-16 lg:px-12">
          <p className="text-[9px] font-semibold uppercase tracking-[.22em] text-gold-500">A considered pairing</p>
          <h2 className="mt-2 font-display text-4xl text-wine-950 sm:text-5xl">Related pieces</h2>
          {catalogueLoading ? (
            <p role="status" className="py-12 text-center text-sm text-ink/60">Finding pieces from this collection…</p>
          ) : catalogueError ? (
            <p role="alert" className="py-12 text-center text-sm text-ink/65">Related pieces are currently unavailable.</p>
          ) : relatedProducts.length > 0 ? (
            <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-8">
              {relatedProducts.map((relatedProduct, index) => (
                <ProductCard key={relatedProduct.id} product={relatedProduct} index={index} />
              ))}
            </div>
          ) : (
            <p className="mt-6 max-w-xl text-sm leading-6 text-ink/65">
              No other pieces are currently listed in this collection.
            </p>
          )}
        </div>
      </section>

      <SiteFooter />

      <dialog
        ref={sizeGuideRef}
        aria-labelledby="size-guide-title"
        onCancel={() => setSizeGuideOpen(false)}
        onClose={() => setSizeGuideOpen(false)}
        onClick={event => {
          if (event.target === event.currentTarget) setSizeGuideOpen(false);
        }}
        className="m-auto max-h-[85vh] w-[calc(100%-2rem)] max-w-lg border-0 bg-ivory-50 p-0 text-ink shadow-xl backdrop:bg-wine-950/70"
      >
        <div className="p-5 sm:p-8">
          <div className="flex items-start justify-between gap-5">
            <div>
              <p className="text-[9px] font-semibold uppercase tracking-[.2em] text-gold-500">Saawariya fit notes</p>
              <h2 id="size-guide-title" className="mt-2 font-display text-3xl text-wine-950">Size guide</h2>
            </div>
            <button
              type="button"
              autoFocus
              aria-label="Close size guide"
              onClick={() => setSizeGuideOpen(false)}
              className="grid h-10 w-10 shrink-0 place-items-center border border-wine-900/15 text-wine-900"
            >
              <X size={17} aria-hidden="true" />
            </button>
          </div>
          <div className="mt-6 border-t border-wine-900/10 pt-5">
            <p className="text-sm leading-6 text-ink/70">
              The catalogue lists this piece as {selectedVariant?.size || "size information not provided"}.
            </p>
            <div className="mt-4 border border-gold-500/30 bg-ivory-100/70 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-wine-900">Measurement guide pending</p>
              <p className="mt-2 text-sm leading-6 text-ink/65">
                Garment measurements are not available in the product information. Detailed sizing guidance can be added when supplied by the Saawariya team.
              </p>
            </div>
          </div>
        </div>
      </dialog>

      <dialog
        ref={zoomRef}
        aria-label={`${product.name} image zoom`}
        onCancel={() => setZoomOpen(false)}
        onClose={() => setZoomOpen(false)}
        onClick={event => {
          if (event.target === event.currentTarget) setZoomOpen(false);
        }}
        className="m-auto max-h-[92vh] w-[calc(100%-1rem)] max-w-5xl border-0 bg-ivory-50 p-2 shadow-xl backdrop:bg-wine-950/80 sm:p-4"
      >
        <div className="relative">
          <button
            type="button"
            autoFocus
            aria-label="Close image zoom"
            onClick={() => setZoomOpen(false)}
            className="absolute right-2 top-2 z-10 grid h-10 w-10 place-items-center bg-ivory-50/95 text-wine-900 shadow-sm"
          >
            <X size={18} aria-hidden="true" />
          </button>
          <div className="relative mx-auto aspect-[4/5] max-h-[85vh] w-full sm:aspect-[4/3]">
            <CatalogueImage
              src={activeImage?.url}
              alt={activeImage?.alt || product.name}
              fill
              sizes="(max-width: 640px) 100vw, 80vw"
              className="object-contain"
            />
          </div>
          {galleryImages.length > 1 && (
            <div className="mt-2 flex justify-center gap-3">
              <button type="button" aria-label="Previous product image" onClick={() => showImage(activeImageIndex - 1)} className="grid h-10 w-10 place-items-center border border-wine-900/20 text-wine-900">
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <button type="button" aria-label="Next product image" onClick={() => showImage(activeImageIndex + 1)} className="grid h-10 w-10 place-items-center border border-wine-900/20 text-wine-900">
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </dialog>
    </main>
  );
}
