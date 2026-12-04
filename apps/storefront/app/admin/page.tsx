"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import { Activity, ArrowUpRight, Boxes, CircleAlert, LayoutDashboard, LoaderCircle, Package, RefreshCw, ShoppingBag, Store, CheckCircle2, XCircle } from "lucide-react";
import { adminFetch, getAdminToken } from "@/lib/admin-api";

const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
type InventoryRow = { id: string; sku: string; size?: string | null; color?: string | null; onHand: number; reserved: number; available: number; isActive: boolean; lowStock: boolean; outOfStock: boolean; product: { id: string; name: string; slug: string; status: string; media?: Array<{ url: string }> } };
type Dashboard = { inventory: { variantCount: number; onHand: number; reserved: number; available: number; lowStockCount: number }; todayStoreSales: { receipts: number; units: number; revenue: string | number }; recentSales: Array<{ id: string; receiptNo: string; quantity: number; total: string | number; createdAt: string; variant?: { sku: string; product?: { name: string } } }>; recentInventoryEvents: Array<{ id: string; eventType: string; quantity: number; createdAt: string; variant?: { sku: string; product?: { name: string } } }> };
type Notice = { kind: "success" | "error"; text: string };
const money = (value: number | string) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value) || 0);

export default function AdminPage() {
  const [token, setToken] = useState("");
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState<"Overview" | "Inventory" | "Counter sales">("Overview");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [variantId, setVariantId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [delta, setDelta] = useState("5");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [realtime, setRealtime] = useState(false);

  useEffect(() => {
    const saved = getAdminToken();
    setToken(saved);
  }, []);

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    return adminFetch(`${path}`, init);
  }, []);

  const refresh = useCallback(async (quiet = false) => {
    if (!token) return;
    if (!quiet) setLoading(true);
    try {
      const [summary, rows] = await Promise.all([request("/operations/dashboard"), request("/operations/inventory")]);
      setDashboard(summary as Dashboard);
      setInventory(rows as InventoryRow[]);
      setNotice(null);
    } catch (error) {
      setNotice({ kind: "error", text: error instanceof Error ? error.message : "Could not load operations data." });
    } finally { if (!quiet) setLoading(false); }
  }, [request, token]);

  useEffect(() => {
    if (!token) { setRealtime(false); return; }
    void refresh();
    const id = window.setInterval(() => void refresh(true), 30000);
    const socket = io(`${API.replace(/\/api\/v1$/, "")}/operations`, { auth: { token }, transports: ["websocket", "polling"] });
    socket.on("connect", () => setRealtime(true));
    socket.on("disconnect", () => setRealtime(false));
    socket.on("inventory.updated", () => void refresh(true));
    socket.on("store-sale.created", () => void refresh(true));
    socket.on("connect_error", () => setRealtime(false));
    return () => { window.clearInterval(id); socket.disconnect(); setRealtime(false); };
  }, [refresh, token]);

  const submitOperation = async (kind: "sale" | "adjust") => {
    if (!variantId) { setNotice({ kind: "error", text: "Choose a product variant first." }); return; }
    setBusy(true);
    try {
      const body = kind === "sale" ? { variantId, quantity: Number(quantity), note: note || undefined } : { variantId, delta: Number(delta), note: note || undefined };
      const result = await request(kind === "sale" ? "/operations/store-sales" : "/operations/inventory/adjust", { method: "POST", body: JSON.stringify(body) }) as { receiptNo?: string };
      setNotice({ kind: "success", text: kind === "sale" ? `Sale recorded. Receipt ${result.receiptNo || "created"}.` : "Inventory adjustment recorded." });
      setNote(""); await refresh(true);
    } catch (error) { setNotice({ kind: "error", text: error instanceof Error ? error.message : "Operation failed." }); }
    finally { setBusy(false); }
  };

  const menu = useMemo(() => [{ name: "Overview" as const, icon: LayoutDashboard }, { name: "Inventory" as const, icon: Boxes }, { name: "Counter sales" as const, icon: Store }], []);
  const statCards = dashboard ? [
    { label: "Units on hand", value: dashboard.inventory.onHand.toLocaleString("en-IN"), detail: `${dashboard.inventory.reserved} reserved`, icon: Boxes },
    { label: "Available units", value: dashboard.inventory.available.toLocaleString("en-IN"), detail: `${dashboard.inventory.variantCount} active variants`, icon: Package },
    { label: "Counter sales today", value: money(dashboard.todayStoreSales.revenue), detail: `${dashboard.todayStoreSales.receipts} receipts · ${dashboard.todayStoreSales.units} units`, icon: Store },
    { label: "Low stock variants", value: String(dashboard.inventory.lowStockCount), detail: "Review replenishment", icon: CircleAlert },
  ] : [];

  return <div className="min-h-screen bg-[#F7F5F0] text-ink md:flex">
    <aside className="hidden w-60 shrink-0 flex-col border-r border-wine-900/10 bg-ivory-50 p-5 md:flex">
      <Link href="/" className="font-display text-3xl text-wine-900">saawariya<span className="ml-2 align-top font-sans text-[9px] uppercase tracking-widest text-gold-500">Studio</span></Link>
      <p className="mb-8 mt-2 text-[9px] uppercase tracking-[.18em] text-ink/40">Commerce workspace</p>
      <nav className="space-y-1">{menu.map(({ name, icon: Icon }) => <button key={name} onClick={() => setActive(name)} className={`flex w-full items-center gap-3 px-3 py-3 text-left text-xs transition ${active === name ? "bg-wine-900 text-white" : "text-ink/65 hover:bg-ivory-100 hover:text-wine-900"}`}><Icon size={16}/>{name}</button>)}</nav>
      <div className="mt-auto border-t border-wine-900/10 pt-5"><div className="flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-full bg-gold-300/40 font-display text-lg text-wine-900">S</div><div><p className="text-xs font-semibold text-wine-900">Saawariya Studio</p><p className="mt-1 text-[10px] text-ink/45">Staff operations</p></div></div></div>
    </aside>
    <main className="min-w-0 flex-1">
      <header className="flex min-h-[72px] flex-wrap items-center justify-between gap-3 border-b border-wine-900/10 bg-ivory-50 px-5 py-4 sm:px-8"><div><p className="text-[9px] uppercase tracking-[.2em] text-gold-500">Live operations workspace</p><h1 className="mt-1 font-display text-2xl text-wine-900">{active}</h1></div><div className="flex flex-wrap items-center gap-3"><span className={`flex items-center gap-1.5 text-[10px] ${dashboard ? "text-emerald-700" : "text-ink/45"}`}><Activity size={13}/>{dashboard ? (realtime ? "Live updates connected" : "Connected · polling fallback") : "Not connected"}</span><button onClick={() => void refresh()} disabled={!token || loading} aria-label="Refresh data" className="border border-wine-900/15 p-2 text-wine-900 disabled:opacity-40"><RefreshCw size={15} className={loading ? "animate-spin" : ""}/></button><Link href="/admin/orders" className="text-[10px] uppercase tracking-widest text-wine-900">Orders ↗</Link><Link href="/admin/products" className="text-[10px] uppercase tracking-widest text-wine-900">Products ↗</Link><Link href="/admin/categories" className="text-[10px] uppercase tracking-widest text-wine-900">Categories ↗</Link><Link href="/admin/customers" className="text-[10px] uppercase tracking-widest text-wine-900">Customers ↗</Link><Link href="/admin/analytics" className="text-[10px] uppercase tracking-widest text-wine-900">Analytics ↗</Link><Link href="/" className="text-[10px] uppercase tracking-widest text-wine-900">View store ↗</Link></div></header>
      <div className="mx-auto max-w-[1400px] space-y-6 p-5 sm:p-8">
        {token && <section className="border border-wine-900/10 bg-ivory-50 p-5 sm:p-6"><h2 className="font-display text-xl text-wine-950">Operations connected</h2><p className="mt-1 text-xs leading-5 text-ink/55">Your verified admin session is being used automatically for inventory and operations requests.</p></section>}
        {notice && <div role="status" className={`flex items-start gap-2 border p-3 text-xs ${notice.kind === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{notice.kind === "error" ? <XCircle size={16}/> : <CheckCircle2 size={16}/>}<span>{notice.text}</span></div>}
        {!dashboard && <div className="border border-dashed border-wine-900/20 bg-white/50 p-8 text-center"><ShoppingBag className="mx-auto text-gold-500" size={26}/><h2 className="mt-3 font-display text-2xl text-wine-900">Your store data, not sample numbers.</h2><p className="mx-auto mt-2 max-w-lg text-xs leading-5 text-ink/55">{token ? "Loading live inventory and counter sales from PostgreSQL…" : "Your verified admin session is required to load operations data."}</p></div>}
        {dashboard && active === "Overview" && <>
          <div><h2 className="font-display text-3xl text-wine-950">Good to see you.</h2><p className="mt-1 text-xs text-ink/50">Live inventory and in-store sales summary.</p></div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{statCards.map(({ label, value, detail, icon: Icon }) => <div key={label} className="border border-wine-900/10 bg-ivory-50 p-5"><div className="flex items-center justify-between"><span className="text-[10px] text-ink/55">{label}</span><Icon size={16} className="text-gold-500"/></div><p className="mt-4 font-display text-3xl text-wine-950">{value}</p><p className="mt-2 text-[10px] text-ink/50">{detail}</p></div>)}</div>
          <div className="grid gap-6 xl:grid-cols-2"><section className="border border-wine-900/10 bg-ivory-50"><div className="border-b border-wine-900/10 p-5"><h2 className="font-display text-2xl text-wine-900">Recent counter sales</h2><p className="mt-1 text-[10px] text-ink/45">Recorded receipts from the database</p></div>{dashboard.recentSales.length ? <div className="divide-y divide-wine-900/5">{dashboard.recentSales.map(sale => <div key={sale.id} className="flex items-center justify-between gap-3 p-4"><div><p className="text-xs font-semibold text-wine-900">{sale.variant?.product?.name || sale.variant?.sku || "Store sale"}</p><p className="mt-1 text-[10px] text-ink/45">{sale.receiptNo} · {new Date(sale.createdAt).toLocaleString("en-IN")}</p></div><div className="text-right"><p className="text-xs font-semibold">{money(sale.total)}</p><p className="mt-1 text-[10px] text-ink/45">Qty {sale.quantity}</p></div></div>)}</div> : <p className="p-5 text-xs text-ink/50">No counter sales recorded yet.</p>}</section>
          <section className="border border-wine-900/10 bg-ivory-50"><div className="flex items-center justify-between border-b border-wine-900/10 p-5"><div><h2 className="font-display text-2xl text-wine-900">Inventory watch</h2><p className="mt-1 text-[10px] text-ink/45">Variants with five or fewer available units</p></div><button onClick={() => setActive("Inventory")} className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-widest text-wine-900">Manage <ArrowUpRight size={13}/></button></div><div className="divide-y divide-wine-900/5">{inventory.filter(item => item.lowStock).slice(0, 5).map(item => <div key={item.id} className="flex items-center justify-between gap-3 p-4"><div><p className="text-xs font-semibold text-wine-900">{item.product.name}</p><p className="mt-1 text-[10px] text-ink/45">{item.sku}{item.size ? ` · ${item.size}` : ""}{item.color ? ` · ${item.color}` : ""}</p></div><span className="text-xs font-semibold text-amber-700">{item.available} left</span></div>)}{inventory.every(item => !item.lowStock) && <p className="p-5 text-xs text-ink/50">No low-stock variants detected.</p>}</div></section></div>
        </>}
        {dashboard && active === "Inventory" && <section className="border border-wine-900/10 bg-ivory-50"><div className="border-b border-wine-900/10 p-5"><h2 className="font-display text-2xl text-wine-900">Inventory by variant</h2><p className="mt-1 text-[10px] text-ink/45">Includes inactive and out-of-stock variants. Available = on hand − reserved.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left"><thead className="bg-ivory-100/70 text-[9px] uppercase tracking-wider text-ink/45"><tr>{["Product / SKU", "On hand", "Reserved", "Available", "Status"].map(h => <th key={h} className="px-5 py-3 font-medium">{h}</th>)}</tr></thead><tbody>{inventory.map(item => <tr key={item.id} className="border-t border-wine-900/5 text-xs"><td className="px-5 py-4 font-semibold text-wine-900">{item.product.name}<p className="mt-1 text-[9px] font-normal text-ink/40">{item.sku}{item.size ? ` · ${item.size}` : ""}{item.color ? ` · ${item.color}` : ""}</p></td><td className="px-5 py-4">{item.onHand}</td><td className="px-5 py-4">{item.reserved}</td><td className="px-5 py-4 font-semibold">{item.available}</td><td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-[9px] ${!item.isActive || item.product.status !== "ACTIVE" ? "bg-ink/5 text-ink/50" : item.outOfStock ? "bg-red-50 text-red-800" : item.lowStock ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>{!item.isActive ? "Variant inactive" : item.product.status !== "ACTIVE" ? item.product.status : item.outOfStock ? "Out of stock" : item.lowStock ? "Low stock" : "Healthy"}</span></td></tr>)}</tbody></table>{!inventory.length && <p className="p-5 text-xs text-ink/50">No inventory variants found.</p>}</div></section>}
        {dashboard && active === "Counter sales" && <div className="grid gap-6 xl:grid-cols-[.85fr_1.15fr]"><section className="border border-wine-900/10 bg-ivory-50 p-5 sm:p-6"><h2 className="font-display text-2xl text-wine-900">Record a store sale</h2><p className="mt-1 text-xs leading-5 text-ink/50">Stock is checked and decremented by the server in a database transaction.</p><form className="mt-5 space-y-4" onSubmit={e => { e.preventDefault(); void submitOperation("sale"); }}><label className="block text-[10px] font-semibold uppercase tracking-widest text-wine-900">Product variant<select required value={variantId} onChange={e => setVariantId(e.target.value)} className="mt-2 w-full border border-wine-900/15 bg-white px-3 py-3 text-xs"><option value="">Choose a variant</option>{inventory.filter(item => item.available > 0 && item.isActive && item.product.status === "ACTIVE").map(item => <option key={item.id} value={item.id}>{item.product.name} — {item.sku} ({item.available} available)</option>)}</select></label><label className="block text-[10px] font-semibold uppercase tracking-widest text-wine-900">Quantity<input type="number" min="1" max="100" required value={quantity} onChange={e => setQuantity(e.target.value)} className="mt-2 w-full border border-wine-900/15 bg-white px-3 py-3 text-xs"/></label><label className="block text-[10px] font-semibold uppercase tracking-widest text-wine-900">Note (optional)<input value={note} onChange={e => setNote(e.target.value)} maxLength={500} placeholder="Receipt note" className="mt-2 w-full border border-wine-900/15 bg-white px-3 py-3 text-xs"/></label><button disabled={busy || !inventory.some(item => item.id === variantId && item.available >= Number(quantity))} className="flex w-full items-center justify-center gap-2 bg-wine-900 px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-white disabled:opacity-40">{busy && <LoaderCircle size={14} className="animate-spin"/>}Record sale</button></form></section>
          <section className="border border-wine-900/10 bg-ivory-50 p-5 sm:p-6"><h2 className="font-display text-2xl text-wine-900">Adjust stock</h2><p className="mt-1 text-xs leading-5 text-ink/50">Use positive values for incoming stock and negative values for write-offs. Reserved stock cannot be removed.</p><form className="mt-5 space-y-4" onSubmit={e => { e.preventDefault(); void submitOperation("adjust"); }}><label className="block text-[10px] font-semibold uppercase tracking-widest text-wine-900">Product variant<select required value={variantId} onChange={e => setVariantId(e.target.value)} className="mt-2 w-full border border-wine-900/15 bg-white px-3 py-3 text-xs"><option value="">Choose a variant</option>{inventory.map(item => <option key={item.id} value={item.id}>{item.product.name} — {item.sku} (on hand: {item.onHand})</option>)}</select></label><label className="block text-[10px] font-semibold uppercase tracking-widest text-wine-900">Stock change<input type="number" min="-100000" max="100000" required value={delta} onChange={e => setDelta(e.target.value)} className="mt-2 w-full border border-wine-900/15 bg-white px-3 py-3 text-xs"/></label><label className="block text-[10px] font-semibold uppercase tracking-widest text-wine-900">Reason (optional)<input value={note} onChange={e => setNote(e.target.value)} maxLength={500} placeholder="Restock, damaged item, stock count…" className="mt-2 w-full border border-wine-900/15 bg-white px-3 py-3 text-xs"/></label><button disabled={busy || Number(delta) === 0} className="flex w-full items-center justify-center gap-2 border border-wine-900/20 px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-wine-900 disabled:opacity-40">{busy && <LoaderCircle size={14} className="animate-spin"/>}Save adjustment</button></form></section></div>}
        <p className="text-[10px] leading-5 text-ink/40">Operational data is fetched from the API and refreshed every 30 seconds. This UI does not substitute for server-side authorization, audit logging, database backups, or payment reconciliation.</p>
      </div>
    </main>
  </div>;
}
