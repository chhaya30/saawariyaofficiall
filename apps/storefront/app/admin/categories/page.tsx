"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Save } from "lucide-react";
import { adminFetch, getAdminToken } from "@/lib/admin-api";

type Category = { id: string; name: string; slug: string; description?: string | null; imageUrl?: string | null; isActive: boolean; sortOrder: number; _count?: { products: number } };
type CategoryForm = { name: string; slug: string; description: string; imageUrl: string };
const empty: CategoryForm = { name: "", slug: "", description: "", imageUrl: "" };

export default function AdminCategoriesPage() {
  const [token, setToken] = useState("");
  const [items, setItems] = useState<Category[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [form, setForm] = useState<CategoryForm>(empty);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => setToken(getAdminToken()), []);
  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    return adminFetch(path, init);
  }, []);

  const refresh = useCallback(async () => {
    if (!token) return;
    try { setItems(await request("/admin/categories") as Category[]); setNotice(""); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Could not load categories."); }
  }, [request, token]);
  useEffect(() => { void refresh(); }, [refresh]);

  function choose(category: Category) {
    setSelectedId(category.id);
    setForm({ name: category.name, slug: category.slug, description: category.description || "", imageUrl: category.imageUrl || "" });
  }

  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true);
    try {
      const body = { ...form, imageUrl: form.imageUrl || null };
      if (selectedId) await request(`/admin/categories/${selectedId}`, { method: "PATCH", body: JSON.stringify(body) });
      else await request("/admin/categories", { method: "POST", body: JSON.stringify(body) });
      setNotice(selectedId ? "Category updated." : "Category created.");
      setSelectedId(""); setForm(empty); await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save category."); }
    finally { setBusy(false); }
  }

  async function toggleActive(category: Category) {
    try {
      await request(`/admin/categories/${category.id}`, { method: "PATCH", body: JSON.stringify({ isActive: !category.isActive }) });
      setNotice(category.isActive ? "Category deactivated. Existing product links were preserved." : "Category activated.");
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not update category."); }
  }

  async function move(index: number, direction: -1 | 1) {
    const next = [...items];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next);
    try {
      const updated = await request("/admin/categories/reorder", { method: "POST", body: JSON.stringify({ ids: next.map(item => item.id) }) });
      setItems(updated as Category[]);
      setNotice("Category order saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not reorder categories.");
      await refresh();
    }
  }

  const setField = (key: keyof CategoryForm, value: string) => setForm(current => ({ ...current, [key]: value }));

  return <main className="min-h-screen bg-[#F7F5F0] px-5 py-8 text-ink sm:px-8">
    <div className="mx-auto max-w-6xl">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs text-wine-900"><ArrowLeft size={14}/> Operations dashboard</Link>
      <header className="mt-6"><p className="text-[9px] uppercase tracking-[.2em] text-gold-500">Saawariya Studio</p><h1 className="mt-2 font-display text-4xl text-wine-950">Categories and collections</h1><p className="mt-2 text-sm text-ink/55">Categories are stored in the catalogue database; no fixed category list is imposed.</p></header>
      {notice && <p role="status" className="mt-5 border border-wine-900/15 bg-white p-4 text-sm">{notice}</p>}
      {!token && <p className="mt-5 border bg-white p-4 text-sm">Admin session unavailable. Please sign in again.</p>}
      <div className="mt-7 grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
        <section className="border border-wine-900/10 bg-white">
          <div className="border-b p-4"><h2 className="font-display text-2xl text-wine-900">Category order</h2><p className="mt-1 text-xs text-ink/50">Use arrows to set storefront order; deactivation preserves products.</p></div>
          <div className="divide-y">{items.map((category, index) => <div key={category.id} className="flex items-center gap-3 p-4">
            <div className="flex flex-col"><button disabled={index === 0} onClick={() => void move(index, -1)} aria-label={`Move ${category.name} up`} className="p-1 disabled:opacity-25"><ArrowUp size={14}/></button><button disabled={index === items.length - 1} onClick={() => void move(index, 1)} aria-label={`Move ${category.name} down`} className="p-1 disabled:opacity-25"><ArrowDown size={14}/></button></div>
            <button onClick={() => choose(category)} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-semibold text-wine-900">{category.name}</span><span className="mt-1 block text-xs text-ink/50">/{category.slug} · order {category.sortOrder} · {category._count?.products ?? 0} linked products</span></button>
            {category.isActive && <Link href={`/collections/${category.slug}`} target="_blank" className="text-[10px] text-wine-900 underline">View products</Link>}
            <span className={`text-[9px] uppercase tracking-widest ${category.isActive ? "text-emerald-700" : "text-ink/40"}`}>{category.isActive ? "Active" : "Inactive"}</span>
            <button onClick={() => void toggleActive(category)} className="border px-2 py-2 text-[10px]">{category.isActive ? "Deactivate" : "Activate"}</button>
          </div>)}
            {!items.length && <p className="p-5 text-sm text-ink/50">No categories have been created.</p>}
          </div>
        </section>
        <form onSubmit={save} className="h-fit space-y-3 border border-wine-900/10 bg-white p-5">
          <div className="flex items-center justify-between"><h2 className="font-display text-2xl text-wine-900">{selectedId ? "Edit category" : "New category"}</h2>{selectedId && <button type="button" onClick={() => { setSelectedId(""); setForm(empty); }} className="text-xs underline">New</button>}</div>
          <input required minLength={2} maxLength={100} value={form.name} onChange={event => { const name = event.target.value; setField("name", name); if (!selectedId && (!form.slug || form.slug === form.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""))) setField("slug", name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")); }} placeholder="Category name" className="w-full border p-3 text-sm"/>
          <input required minLength={2} maxLength={120} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={form.slug} onChange={event => setField("slug", event.target.value)} placeholder="category-slug" className="w-full border p-3 text-sm"/>
          <textarea maxLength={500} value={form.description} onChange={event => setField("description", event.target.value)} placeholder="Description (optional)" rows={3} className="w-full border p-3 text-sm"/>
          <input type="url" value={form.imageUrl} onChange={event => setField("imageUrl", event.target.value)} placeholder="HTTPS image URL (optional)" className="w-full border p-3 text-sm"/>
          <button disabled={busy || !token} className="flex w-full items-center justify-center gap-2 bg-wine-900 px-4 py-3 text-xs uppercase tracking-widest text-white disabled:opacity-50"><Save size={14}/>{busy ? "Saving…" : "Save category"}</button>
        </form>
      </div>
    </div>
  </main>;
}
