"use client";

import Link from "next/link";
import Image from "next/image";
import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowLeft, ImagePlus, Plus, RefreshCw, Save, X } from "lucide-react";
import { adminFetch, getAdminToken, uploadAdminFile } from "@/lib/admin-api";
import { CatalogueImage } from "@/components/catalogue-image";

type Category = { id: string; name: string; isActive: boolean };
type Product = {
  id: string; name: string; slug: string; description: string; shortDescription?: string | null;
  status: string; basePrice: string | number; compareAtPrice?: string | number | null;
  categoryId?: string | null; tags: string[]; isFeatured: boolean;
  category?: Category | null;
  media: Array<{ id: string; url: string; alt?: string | null; sortOrder: number }>;
  variants: Array<{ id: string; sku: string; size?: string | null; color?: string | null; price?: string | number | null; onHand: number; reserved: number; isActive: boolean }>;
};
type PageResult = { items: Product[]; total: number; page: number; pageSize: number };
type ProductForm = { name: string; slug: string; description: string; shortDescription: string; basePrice: string; compareAtPrice: string; categoryId: string; isFeatured: boolean; isNewArrival: boolean; status: string };
type ImagePreview = { file: File; url: string };
const emptyForm: ProductForm = { name: "", slug: "", description: "", shortDescription: "", basePrice: "", compareAtPrice: "", categoryId: "", isFeatured: false, isNewArrival: false, status: "DRAFT" };
const money = (value: string | number) => `₹${Number(value).toLocaleString("en-IN")}`;
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const maxImageSize = 5 * 1024 * 1024;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export default function AdminProductsPage() {
  const [token, setToken] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const selected = products.find(product => product.id === selectedId) ?? null;
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [newSku, setNewSku] = useState("");
  const [newSize, setNewSize] = useState("");
  const [newColor, setNewColor] = useState("");
  const [newVariantPrice, setNewVariantPrice] = useState("");
  const [newStock, setNewStock] = useState("0");
  const [stockDelta, setStockDelta] = useState<Record<string, string>>({});
  const [mediaUrl, setMediaUrl] = useState("");
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<ImagePreview[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadingFile, setUploadingFile] = useState("");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => setToken(getAdminToken()), []);
  useEffect(() => {
    const previews = uploadFiles.map(file => ({ file, url: URL.createObjectURL(file) }));
    setImagePreviews(previews);
    return () => previews.forEach(preview => URL.revokeObjectURL(preview.url));
  }, [uploadFiles]);

  const request = useCallback((path: string, init: RequestInit = {}) => adminFetch(path, init), []);

  const refresh = useCallback(async (searchTerm = search, pageNumber = page) => {
    if (!token) return;
    try {
      const params = new URLSearchParams({ page: String(pageNumber), pageSize: "25" });
      if (searchTerm.trim()) params.set("search", searchTerm.trim());
      if (statusFilter) params.set("status", statusFilter);
      const [result, categoryList] = await Promise.all([
        request(`/admin/products?${params}`) as Promise<PageResult>,
        request("/admin/categories") as Promise<Category[]>,
      ]);
      setProducts(result.items);
      setTotal(result.total);
      setCategories(categoryList);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not load catalogue.");
    }
  }, [page, request, search, statusFilter, token]);

  useEffect(() => { void refresh(); }, [refresh]);

  function choose(product: Product) {
    setSelectedId(product.id);
    setForm({
      name: product.name, slug: product.slug, description: product.description,
      shortDescription: product.shortDescription || "", basePrice: String(product.basePrice),
      compareAtPrice: product.compareAtPrice == null ? "" : String(product.compareAtPrice),
      categoryId: product.categoryId || "", isFeatured: product.isFeatured,
      isNewArrival: product.tags.includes("new-arrival"), status: product.status,
    });
  }

  async function submitProduct(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const tags = selected ? [...selected.tags.filter(tag => tag !== "new-arrival")] : [];
      if (form.isNewArrival) tags.push("new-arrival");
      const body = {
        name: form.name, slug: form.slug, description: form.description,
        shortDescription: form.shortDescription || undefined, basePrice: Number(form.basePrice),
        compareAtPrice: form.compareAtPrice ? Number(form.compareAtPrice) : null,
        categoryId: form.categoryId || null, isFeatured: form.isFeatured, tags, status: form.status,
      };
      if (selected) {
        await request(`/admin/products/${selected.id}`, { method: "PATCH", body: JSON.stringify(body) });
      } else {
        const created = await request("/admin/products", { method: "POST", body: JSON.stringify(body) }) as { id: string };
        setSelectedId(created.id);
        setSearch("");
        setPage(1);
      }
      setNotice(selected ? "Product changes saved." : "Product created as a draft. Add variants and images before publishing.");
      await refresh(selected ? search : "", selected ? page : 1);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save product.");
    } finally { setBusy(false); }
  }

  async function archive(product: Product) {
    const action = product.status === "ARCHIVED" ? "restore as a draft" : "archive";
    if (!window.confirm(`Are you sure you want to ${action} ${product.name}?`)) return;
    try {
      if (product.status === "ARCHIVED") {
        await request(`/admin/products/${product.id}`, { method: "PATCH", body: JSON.stringify({ status: "DRAFT" }) });
      } else {
        await request(`/admin/products/${product.id}`, { method: "DELETE" });
      }
      setNotice(product.status === "ARCHIVED" ? "Product restored as a draft." : "Product archived.");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Product status change failed."); }
  }

  async function addVariant(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      await request(`/admin/products/${selected.id}/variants`, {
        method: "POST",
        body: JSON.stringify({ sku: newSku, size: newSize || undefined, color: newColor || undefined, price: newVariantPrice ? Number(newVariantPrice) : undefined, onHand: Number(newStock) }),
      });
      setNewSku(""); setNewSize(""); setNewColor(""); setNewVariantPrice(""); setNewStock("0");
      setNotice("Variant added. Its opening stock was recorded in inventory history.");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not add variant."); }
  }

  async function updateVariant(variant: Product["variants"][number], patch: Record<string, unknown>) {
    if (!selected) return;
    try {
      await request(`/admin/products/${selected.id}/variants/${variant.id}`, { method: "PATCH", body: JSON.stringify(patch) });
      setNotice("Variant updated.");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not update variant."); }
  }

  async function adjustStock(variantId: string) {
    const delta = Number(stockDelta[variantId]);
    if (!Number.isInteger(delta) || delta === 0) { setNotice("Enter a non-zero whole number for the stock adjustment."); return; }
    try {
      await request("/operations/inventory/adjust", { method: "POST", body: JSON.stringify({ variantId, delta, note: "Admin product editor stock adjustment" }) });
      setStockDelta(current => ({ ...current, [variantId]: "" }));
      setNotice("Stock adjustment recorded in inventory history.");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not adjust stock."); }
  }

  async function addMedia(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    try {
      await request(`/admin/products/${selected.id}/media`, { method: "POST", body: JSON.stringify({ url: mediaUrl, alt: selected.name }) });
      setMediaUrl("");
      setNotice("Image URL added.");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not add image URL."); }
  }

  function selectUploadFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!selected || !files.length) return;
    const invalid = files.find(file => !allowedImageTypes.has(file.type) || file.size > maxImageSize || file.size === 0);
    if (invalid) {
      setNotice(`${invalid.name}: choose a JPEG, PNG, or WebP image no larger than 5 MB.`);
      return;
    }
    if (selected.media.length + uploadFiles.length + files.length > 20) {
      setNotice("A product can have at most 20 images.");
      return;
    }
    setUploadFiles(current => [...current, ...files]);
    setNotice(`${files.length} image${files.length === 1 ? "" : "s"} ready to preview.`);
  }

  async function uploadSelectedImages() {
    if (!selected || !uploadFiles.length || uploadBusy) return;
    setUploadBusy(true);
    let completed = 0;
    try {
      for (const file of uploadFiles) {
        setUploadingFile(file.name);
        setUploadProgress(0);
        await uploadAdminFile(`/admin/products/${selected.id}/media/upload`, file, setUploadProgress);
        completed += 1;
      }
      setUploadFiles([]);
      setNotice(`${completed} image${completed === 1 ? "" : "s"} uploaded and saved.`);
    } catch (error) {
      setUploadFiles(current => current.slice(completed));
      setNotice(`Uploaded ${completed} of ${uploadFiles.length} images. ${error instanceof Error ? error.message : "The upload failed."}`);
    } finally {
      setUploadingFile("");
      setUploadProgress(0);
      setUploadBusy(false);
      await refresh();
    }
  }

  async function updateMedia(mediaId: string, patch: { sortOrder?: number; url?: string }) {
    if (!selected) return;
    try {
      await request(`/admin/products/${selected.id}/media/${mediaId}`, { method: "PATCH", body: JSON.stringify(patch) });
      setNotice(patch.sortOrder === 0 ? "Primary image updated." : "Image updated.");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not update image."); }
  }

  async function reorderMedia(mediaId: string, direction: -1 | 1) {
    if (!selected) return;
    const currentIndex = selected.media.findIndex(media => media.id === mediaId);
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= selected.media.length) return;
    const ids = selected.media.map(media => media.id);
    [ids[currentIndex], ids[nextIndex]] = [ids[nextIndex], ids[currentIndex]];
    try {
      await request(`/admin/products/${selected.id}/media/reorder`, { method: "POST", body: JSON.stringify({ ids }) });
      setNotice("Image order saved.");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not reorder images."); }
  }

  async function removeMedia(mediaId: string) {
    if (!selected || !window.confirm("Remove this image from the product? If it is a Saawariya-managed R2 image with no other references, its stored object will also be deleted. External image URLs are not deleted.")) return;
    try {
      await request(`/admin/products/${selected.id}/media/${mediaId}`, { method: "DELETE" });
      setNotice("Image removed from product.");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not remove image."); }
  }

  const setField = (key: keyof ProductForm, value: string | boolean) => setForm(current => ({ ...current, [key]: value }));

  return <main className="min-h-screen bg-[#F7F5F0] px-5 py-8 text-ink sm:px-8">
    <div className="mx-auto max-w-7xl">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs text-wine-900"><ArrowLeft size={14}/> Operations dashboard</Link>
      <header className="mt-6 flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-[9px] uppercase tracking-[.2em] text-gold-500">Saawariya Studio</p><h1 className="mt-2 font-display text-4xl text-wine-950">Product catalogue</h1><p className="mt-2 text-sm text-ink/55">Manage product fields, variants, stock and image URLs.</p></div>
        <button onClick={() => void refresh()} disabled={!token} className="inline-flex items-center gap-2 border border-wine-900/20 px-4 py-2 text-xs disabled:opacity-50"><RefreshCw size={14}/> Refresh</button>
      </header>
      {!token && <p className="mt-5 border bg-white p-4 text-sm">Admin session unavailable. Please sign in again.</p>}
      {notice && <p role="status" className="mt-5 border border-wine-900/15 bg-white p-4 text-sm">{notice}</p>}

      <div className="mt-7 grid items-start gap-6 xl:grid-cols-[minmax(300px,.8fr)_minmax(550px,1.4fr)]">
        <section className="border border-wine-900/10 bg-white">
          <div className="border-b p-4"><h2 className="font-display text-2xl text-wine-900">Catalogue ({total})</h2><input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Search products" className="mt-3 w-full border p-2.5 text-sm"/><select aria-label="Filter product status" value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setPage(1); }} className="mt-2 w-full border bg-white p-2.5 text-sm"><option value="">All statuses</option><option value="DRAFT">Drafts</option><option value="ACTIVE">Active</option><option value="ARCHIVED">Archived</option></select></div>
          <div className="divide-y">{products.map(product => <button key={product.id} onClick={() => choose(product)} className={`w-full p-4 text-left hover:bg-ivory-50 ${selected?.id === product.id ? "bg-ivory-100" : ""}`}>
            <span className="flex items-start justify-between gap-3"><span className="text-sm font-semibold text-wine-900">{product.name}</span><span className="text-[9px] uppercase tracking-widest text-ink/50">{product.status}</span></span>
            <span className="mt-1 block text-xs text-ink/55">{product.slug} · {money(product.basePrice)} · {product.variants.length} variants</span>
            <span className="mt-1 block text-[10px] text-ink/45">{product.category?.name || "Uncategorized"} · {product.media.length} images</span>
          </button>)}
            {!products.length && <p className="p-5 text-sm text-ink/50">No products match this search.</p>}
          </div>
          <div className="flex items-center justify-between border-t p-3 text-xs"><button disabled={page <= 1} onClick={() => setPage(current => current - 1)} className="border px-3 py-2 disabled:opacity-40">Previous</button><span>Page {page} of {Math.max(1, Math.ceil(total / 25))}</span><button disabled={page * 25 >= total} onClick={() => setPage(current => current + 1)} className="border px-3 py-2 disabled:opacity-40">Next</button></div>
          <button onClick={() => { setSelectedId(""); setForm(emptyForm); }} className="flex w-full items-center justify-center gap-2 border-t bg-ivory-50 p-3 text-xs uppercase tracking-widest text-wine-900"><Plus size={14}/> New product</button>
        </section>

        <div className="space-y-6">
          <form onSubmit={submitProduct} className="space-y-3 border border-wine-900/10 bg-white p-5">
            <div className="flex items-center justify-between gap-3"><h2 className="font-display text-2xl text-wine-900">{selected ? "Edit product" : "Create product"}</h2>{selected && <button type="button" onClick={() => setSelectedId("")} aria-label="Close product editor" className="text-ink/50"><X size={17}/></button>}</div>
            <div className="grid gap-3 sm:grid-cols-2"><input required minLength={2} maxLength={160} value={form.name} onChange={event => { const name = event.target.value; setField("name", name); if (!selected && (!form.slug || form.slug === slugify(form.name))) setField("slug", slugify(name)); }} placeholder="Product name" className="border p-3 text-sm"/><input required minLength={2} maxLength={180} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={form.slug} onChange={event => setField("slug", event.target.value)} placeholder="URL slug" className="border p-3 text-sm"/></div>
            <textarea required value={form.description} onChange={event => setField("description", event.target.value)} placeholder="Product description" rows={4} className="w-full border p-3 text-sm"/>
            <input value={form.shortDescription} onChange={event => setField("shortDescription", event.target.value)} placeholder="Short description (optional)" className="w-full border p-3 text-sm"/>
            <div className="grid gap-3 sm:grid-cols-3"><label className="text-xs">Selling price<input required min="0" step="0.01" type="number" value={form.basePrice} onChange={event => setField("basePrice", event.target.value)} className="mt-1 w-full border p-3 text-sm"/></label><label className="text-xs">Compare-at price<input min="0" step="0.01" type="number" value={form.compareAtPrice} onChange={event => setField("compareAtPrice", event.target.value)} className="mt-1 w-full border p-3 text-sm"/></label><label className="text-xs">Status<select value={form.status} onChange={event => setField("status", event.target.value)} className="mt-1 w-full border bg-white p-3 text-sm">{["DRAFT", "ACTIVE", "ARCHIVED"].map(status => <option key={status}>{status}</option>)}</select></label></div>
            <label className="block text-xs">Category<select value={form.categoryId} onChange={event => setField("categoryId", event.target.value)} className="mt-1 w-full border bg-white p-3 text-sm"><option value="">Uncategorized</option>{categories.map(category => <option key={category.id} value={category.id} disabled={!category.isActive && form.status === "ACTIVE"}>{category.name}{category.isActive ? "" : " (inactive)"}</option>)}</select></label>
            <div className="flex flex-wrap gap-5 text-xs"><label className="flex items-center gap-2"><input type="checkbox" checked={form.isFeatured} onChange={event => setField("isFeatured", event.target.checked)}/> Featured</label><label className="flex items-center gap-2"><input type="checkbox" checked={form.isNewArrival} onChange={event => setField("isNewArrival", event.target.checked)}/> New arrival</label></div>
            <button disabled={busy || !token} className="flex w-full items-center justify-center gap-2 bg-wine-900 px-4 py-3 text-xs uppercase tracking-widest text-white disabled:opacity-50"><Save size={14}/>{busy ? "Saving…" : selected ? "Save product" : "Create draft"}</button>
            {selected && <button type="button" onClick={() => void archive(selected)} className="w-full border border-red-900/20 px-4 py-2 text-xs text-red-800">{selected.status === "ARCHIVED" ? "Restore as draft" : "Archive product"}</button>}
          </form>

          {selected && <>
            <section className="space-y-4 border border-wine-900/10 bg-white p-5">
              <h2 className="font-display text-2xl text-wine-900">Variants and inventory</h2>
              <div className="space-y-3">{selected.variants.map(variant => <div key={variant.id} className="grid gap-2 border-b pb-3 text-xs md:grid-cols-[1fr_1fr_auto]">
                <div><p className="font-semibold">{variant.sku} · {variant.size || "One size"} · {variant.color || "No colour"}</p><p className="mt-1 text-ink/55">Stock {variant.onHand} · reserved {variant.reserved} · available {Math.max(0, variant.onHand - variant.reserved)}</p></div>
                <div className="flex flex-wrap gap-2"><input aria-label="SKU" defaultValue={variant.sku} onBlur={event => event.target.value !== variant.sku && void updateVariant(variant, { sku: event.target.value })} className="w-24 border p-2"/><input aria-label="Size" defaultValue={variant.size || ""} onBlur={event => event.target.value !== (variant.size || "") && void updateVariant(variant, { size: event.target.value || null })} placeholder="Size" className="w-20 border p-2"/><input aria-label="Colour" defaultValue={variant.color || ""} onBlur={event => event.target.value !== (variant.color || "") && void updateVariant(variant, { color: event.target.value || null })} placeholder="Colour" className="w-24 border p-2"/><input aria-label="Variant price" type="number" min="0" step=".01" defaultValue={variant.price == null ? "" : String(variant.price)} onBlur={event => void updateVariant(variant, { price: event.target.value ? Number(event.target.value) : null })} placeholder="Price" className="w-24 border p-2"/></div>
                <div className="flex flex-wrap items-center gap-2"><input aria-label="Stock adjustment" type="number" step="1" value={stockDelta[variant.id] || ""} onChange={event => setStockDelta(current => ({ ...current, [variant.id]: event.target.value }))} placeholder="+/- stock" className="w-24 border p-2"/><button onClick={() => void adjustStock(variant.id)} className="border px-2 py-2">Adjust</button><button onClick={() => void updateVariant(variant, { isActive: !variant.isActive })} className="border px-2 py-2">{variant.isActive ? "Deactivate" : "Restore"}</button></div>
              </div>)}</div>
              <form onSubmit={addVariant} className="grid gap-2 border-t pt-4 sm:grid-cols-2 lg:grid-cols-5">
                <input required value={newSku} onChange={event => setNewSku(event.target.value)} placeholder="SKU" className="border p-2.5 text-xs"/>
                <input value={newSize} onChange={event => setNewSize(event.target.value)} placeholder="Size" className="border p-2.5 text-xs"/>
                <input value={newColor} onChange={event => setNewColor(event.target.value)} placeholder="Colour" className="border p-2.5 text-xs"/>
                <input min="0" step=".01" type="number" value={newVariantPrice} onChange={event => setNewVariantPrice(event.target.value)} placeholder="Price override" className="border p-2.5 text-xs"/>
                <input min="0" type="number" value={newStock} onChange={event => setNewStock(event.target.value)} placeholder="Opening stock" className="border p-2.5 text-xs"/>
                <button className="flex items-center justify-center gap-2 bg-wine-900 p-2.5 text-xs text-white sm:col-span-2 lg:col-span-5"><Plus size={14}/> Add variant</button>
              </form>
            </section>
            <section className="space-y-4 border border-wine-900/10 bg-white p-5">
              <h2 className="font-display text-2xl text-wine-900">Product images</h2>
              <p className="text-xs text-ink/55">Add image URLs or upload JPEG, PNG, and WebP files up to 5 MB each. Uploaded files require API-side Cloudflare R2 configuration.</p>
              <form onSubmit={addMedia} className="flex flex-col gap-2 sm:flex-row"><input required type="url" value={mediaUrl} onChange={event => setMediaUrl(event.target.value)} placeholder="https://… image URL" className="min-w-0 flex-1 border p-3 text-sm"/><button className="flex items-center justify-center gap-2 bg-wine-900 px-4 py-3 text-xs text-white"><ImagePlus size={14}/> Add image URL</button></form>
              <div className="space-y-3 border-t border-wine-900/10 pt-4">
                <label className="block text-xs font-medium text-wine-900" htmlFor="product-image-files">Upload from this device</label>
                <input id="product-image-files" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploadBusy} onChange={selectUploadFiles} className="block w-full text-xs file:mr-3 file:border-0 file:bg-ivory-100 file:px-3 file:py-2 file:text-xs"/>
                {!!imagePreviews.length && <div className="grid gap-3 sm:grid-cols-2">{imagePreviews.map(({ file, url }, index) => <div key={`${file.name}-${file.lastModified}-${index}`} className="overflow-hidden border">
                  <Image src={url} alt={`Preview of ${file.name}`} width={640} height={480} unoptimized className="h-36 w-full bg-ivory-50 object-contain"/>
                  <div className="flex items-center justify-between gap-2 p-2"><span className="truncate text-[10px]" title={file.name}>{file.name} · {(file.size / (1024 * 1024)).toFixed(2)} MB</span><button type="button" disabled={uploadBusy} onClick={() => setUploadFiles(current => current.filter((_, fileIndex) => fileIndex !== index))} aria-label={`Remove ${file.name} from upload selection`} className="shrink-0 border px-2 py-1 text-[10px] disabled:opacity-40">Remove</button></div>
                </div>)}</div>}
                {uploadBusy && <div className="space-y-1" role="status" aria-live="polite"><div className="flex justify-between text-[10px]"><span className="truncate">{uploadingFile}</span><span>{uploadProgress}%</span></div><progress aria-label={`Uploading ${uploadingFile}`} value={uploadProgress} max="100" className="w-full accent-[#6B1F32]"/></div>}
                <button type="button" disabled={!imagePreviews.length || uploadBusy} onClick={() => void uploadSelectedImages()} className="flex items-center justify-center gap-2 border border-wine-900/25 px-4 py-2.5 text-xs text-wine-900 disabled:cursor-not-allowed disabled:opacity-40"><ImagePlus size={14}/>{uploadBusy ? "Uploading…" : `Upload ${imagePreviews.length || ""} image${imagePreviews.length === 1 ? "" : "s"}`}</button>
              </div>
              {!selected.media.length && <p className="text-sm text-ink/50">No images are attached to this product.</p>}
              <div className="grid gap-3 sm:grid-cols-2">{selected.media.map((media, index) => <div key={media.id} className="overflow-hidden border">
                <CatalogueImage src={media.url} alt={media.alt || selected.name} width={800} height={600} unoptimized className="h-48 w-full object-contain" fallbackClassName="h-48 w-full"/>
                <div className="space-y-2 p-3"><input type="url" aria-label={`Replace image ${index + 1} URL`} defaultValue={media.url} onBlur={event => event.target.value !== media.url && void updateMedia(media.id, { url: event.target.value })} className="w-full border p-2 text-xs"/><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[10px] uppercase tracking-widest text-wine-900">{index === 0 ? "Primary image" : `Image ${index + 1}`}</span><div className="flex flex-wrap gap-2">{index > 0 && <button onClick={() => void reorderMedia(media.id, -1)} className="border px-2 py-1 text-[10px]">Move earlier</button>}{index < selected.media.length - 1 && <button onClick={() => void reorderMedia(media.id, 1)} className="border px-2 py-1 text-[10px]">Move later</button>}<button onClick={() => void removeMedia(media.id)} className="border border-red-900/20 px-2 py-1 text-[10px] text-red-800">Remove</button></div></div></div>
              </div>)}</div>
            </section>
          </>}
        </div>
      </div>
    </div>
  </main>;
}
