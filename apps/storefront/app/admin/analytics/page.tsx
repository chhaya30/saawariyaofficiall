"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { adminFetch, getAdminToken } from "@/lib/admin-api";
type Analytics = {
  totalOrders: number; paidRevenue: string | number; codOrders: number; pendingOrders: number; pendingPayments: number;
  bestSellingProducts: Array<{ id?: string; name?: string; slug?: string; unitsSold: number; orderValue: string | number }>;
  lowStockProducts: Array<{ variantId: string; productName: string; sku: string; onHand: number; reserved: number; available: number }>;
  salesOverTime: Array<{ date: string; paidRevenue: string | number }>;
};
type CartProduct = {
  productId: string;
  name: string;
  addEvents: number;
  unitsAdded: number;
  removeEvents: number;
  unitsRemoved: number;
  quantityUpdates: number;
};
type CartAnalytics = {
  inactivityMinutes: number;
  summary: {
    totalCartAdditions: number;
    totalCartRemovals: number;
    totalCheckoutInitiations: number;
    completedPurchases: number;
    abandonedCarts: number;
    cartToPurchaseConversionRate: number;
  };
  dailyActivity: Array<{
    day: string;
    additions: number;
    removals: number;
    checkouts: number;
    purchases: number;
  }>;
  topAddedProducts: CartProduct[];
  topRemovedProducts: CartProduct[];
  productActivity: CartProduct[];
};
const money = (value: number | string) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value) || 0);

export default function AdminAnalyticsPage() {
  const [token, setToken] = useState("");
  const [data, setData] = useState<Analytics | null>(null);
  const [cartData, setCartData] = useState<CartAnalytics | null>(null);
  const [notice, setNotice] = useState("");
  const [cartNotice, setCartNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [cartLoading, setCartLoading] = useState(false);
  const [from, setFrom] = useState(() => new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  useEffect(() => setToken(getAdminToken()), []);
  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const result = await adminFetch<Analytics>("/admin/analytics");
      setData(result as Analytics); setNotice("");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not load analytics."); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { void refresh(); }, [refresh]);
  const refreshCartActivity = useCallback(async () => {
    if (!token) return;
    setCartLoading(true);
    try {
      const query = new URLSearchParams({ from, to });
      const result = await adminFetch<CartAnalytics>(`/admin/analytics/cart-activity?${query.toString()}`);
      setCartData(result);
      setCartNotice("");
    } catch (error) {
      setCartNotice(error instanceof Error ? error.message : "Could not load cart analytics.");
    } finally {
      setCartLoading(false);
    }
  }, [from, to, token]);
  useEffect(() => { void refreshCartActivity(); }, [refreshCartActivity]);
  const maxRevenue = Math.max(1, ...(data?.salesOverTime.map(row => Number(row.paidRevenue)) || [0]));
  const maxActivity = Math.max(1, ...(cartData?.dailyActivity.map(row => Math.max(row.additions, row.removals, row.checkouts, row.purchases)) || [0]));
  const productLists: Array<{
    title: string;
    products: CartProduct[];
    unitsKey: "unitsAdded" | "unitsRemoved";
    eventsKey: "addEvents" | "removeEvents";
  }> = [
    { title: "Most-added products", products: cartData?.topAddedProducts ?? [], unitsKey: "unitsAdded", eventsKey: "addEvents" },
    { title: "Most-removed products", products: cartData?.topRemovedProducts ?? [], unitsKey: "unitsRemoved", eventsKey: "removeEvents" },
  ];

  return <main className="min-h-screen bg-[#F7F5F0] px-5 py-8 text-ink sm:px-8">
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><Link href="/admin" className="inline-flex items-center gap-2 text-xs text-wine-900"><ArrowLeft size={14}/> Operations dashboard</Link><p className="mt-6 text-[9px] uppercase tracking-[.2em] text-gold-500">Saawariya Studio</p><h1 className="mt-2 font-display text-4xl text-wine-950">Commerce analytics</h1></div><button onClick={() => void refresh()} disabled={!token || loading} className="inline-flex items-center gap-2 border border-wine-900/20 px-4 py-2 text-xs disabled:opacity-50"><RefreshCw size={14} className={loading ? "animate-spin" : ""}/> Refresh</button></div>
      <p className="mt-3 text-sm text-ink/55">Paid revenue includes captured payments only. COD orders and pending payments are reported separately.</p>
      {notice && <p role="status" className="mt-5 border bg-white p-4 text-sm">{notice}</p>}
      {!token && <p className="mt-5 border bg-white p-4 text-sm">Admin session unavailable. Please sign in again.</p>}
      {data && <>
        <section className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[["All orders", data.totalOrders], ["Paid revenue", money(data.paidRevenue)], ["COD orders", data.codOrders], ["Pending orders", data.pendingOrders], ["Pending payments", data.pendingPayments]].map(([label, value]) => <article key={String(label)} className="border border-wine-900/10 bg-white p-5"><p className="text-xs text-ink/55">{label}</p><p className="mt-4 font-display text-3xl text-wine-950">{value}</p></article>)}
        </section>
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <section className="border border-wine-900/10 bg-white p-5"><h2 className="font-display text-2xl text-wine-900">Paid sales · last 30 days</h2><p className="mt-1 text-xs text-ink/50">Daily revenue from captured online payments.</p>
            {!data.salesOverTime.length ? <p className="mt-5 text-sm text-ink/50">No captured sales in this period.</p> : <div className="mt-6 max-h-80 space-y-3 overflow-y-auto">{data.salesOverTime.map(row => { const revenue = Number(row.paidRevenue); return <div key={row.date} className="grid grid-cols-[90px_1fr_auto] items-center gap-3 text-xs"><span>{new Date(row.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span><div className="h-3 bg-ivory-100"><div className="h-full bg-wine-900" style={{ width: `${Math.max(2, revenue / maxRevenue * 100)}%` }}/></div><span>{money(revenue)}</span></div>; })}</div>}
          </section>
          <section className="border border-wine-900/10 bg-white p-5"><h2 className="font-display text-2xl text-wine-900">Bestselling products</h2><div className="mt-4 divide-y">{data.bestSellingProducts.map((product, index) => <div key={product.id || `${product.name}-${index}`} className="flex justify-between gap-3 py-3 text-sm"><div><p className="font-semibold text-wine-900">{product.name || "Product"}</p><p className="mt-1 text-xs text-ink/50">{product.unitsSold} units</p></div><span>{money(product.orderValue)}</span></div>)}{!data.bestSellingProducts.length && <p className="py-4 text-sm text-ink/50">No fulfilled or COD sales recorded yet.</p>}</div></section>
          <section className="border border-wine-900/10 bg-white p-5 xl:col-span-2"><h2 className="font-display text-2xl text-wine-900">Low-stock variants</h2><p className="mt-1 text-xs text-ink/50">Five or fewer available units.</p><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[500px] text-left text-sm"><thead className="border-b text-[9px] uppercase tracking-widest text-ink/45"><tr><th className="py-2">Product</th><th>SKU</th><th>On hand</th><th>Reserved</th><th>Available</th></tr></thead><tbody className="divide-y">{data.lowStockProducts.map(item => <tr key={item.variantId}><td className="py-3">{item.productName}</td><td>{item.sku}</td><td>{item.onHand}</td><td>{item.reserved}</td><td className={item.available === 0 ? "font-semibold text-red-700" : ""}>{item.available}</td></tr>)}</tbody></table>{!data.lowStockProducts.length && <p className="py-4 text-sm text-ink/50">No low-stock active variants.</p>}</div></section>
        </div>
      </>}
      {token && <section className="mt-10 border-t border-wine-900/10 pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[9px] uppercase tracking-[.2em] text-gold-500">Cart activity</p>
            <h2 className="mt-2 font-display text-3xl text-wine-950">Cart analytics</h2>
            <p className="mt-2 text-sm text-ink/55">Abandonment uses the latest non-empty cart activity, excludes completed purchases, and pauses for active payment reservations.</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-[9px] uppercase tracking-widest text-ink/55">From<input type="date" value={from} max={to} onChange={event => setFrom(event.target.value)} className="mt-1 block border border-wine-900/15 bg-white px-3 py-2 text-xs"/></label>
            <label className="text-[9px] uppercase tracking-widest text-ink/55">To<input type="date" value={to} min={from} onChange={event => setTo(event.target.value)} className="mt-1 block border border-wine-900/15 bg-white px-3 py-2 text-xs"/></label>
            <button onClick={() => void refreshCartActivity()} disabled={cartLoading} className="inline-flex items-center gap-2 border border-wine-900/20 bg-white px-4 py-2 text-xs disabled:opacity-50"><RefreshCw size={14} className={cartLoading ? "animate-spin" : ""}/> Refresh</button>
          </div>
        </div>
        {cartNotice && <p role="status" className="mt-5 border border-red-900/15 bg-white p-4 text-sm text-red-800">{cartNotice}</p>}
        {!cartData && !cartNotice && <p className="mt-5 border bg-white p-4 text-sm text-ink/55">Loading cart activity…</p>}
        {cartData && <>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[
              ["Cart additions", cartData.summary.totalCartAdditions],
              ["Cart removals", cartData.summary.totalCartRemovals],
              ["Checkout initiations", cartData.summary.totalCheckoutInitiations],
              ["Completed purchases", cartData.summary.completedPurchases],
              ["Abandoned carts", cartData.summary.abandonedCarts],
              ["Checkout conversion", `${cartData.summary.cartToPurchaseConversionRate}%`],
            ].map(([label, value]) => <article key={String(label)} className="border border-wine-900/10 bg-white p-5"><p className="text-xs text-ink/55">{label}</p><p className="mt-3 font-display text-3xl text-wine-950">{value}</p>{label === "Abandoned carts" && <p className="mt-2 text-[10px] text-ink/45">{cartData.inactivityMinutes} minutes of inactivity</p>}</article>)}
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <section className="border border-wine-900/10 bg-white p-5">
              <h3 className="font-display text-2xl text-wine-900">Cart activity over time</h3>
              <p className="mt-1 text-xs text-ink/50">Events are aggregated by day; empty days are omitted.</p>
              {!cartData.dailyActivity.length ? <p className="mt-5 text-sm text-ink/50">No cart activity in this date range.</p> : <div className="mt-5 max-h-80 space-y-3 overflow-y-auto">
                {cartData.dailyActivity.map(row => <div key={row.day} className="grid grid-cols-[68px_1fr] items-center gap-3 text-[10px]">
                  <span>{new Date(`${row.day}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                  <div className="space-y-1">
                    {[["Adds", row.additions, "bg-wine-900"], ["Removes", row.removals, "bg-gold-500"], ["Checkout", row.checkouts, "bg-emerald-700"], ["Purchases", row.purchases, "bg-ink"]].map(([label, value, color]) => <div key={String(label)} className="flex items-center gap-2"><span className="w-14 text-ink/45">{label}</span><div className="h-2 flex-1 bg-ivory-100"><div className={`h-full ${color}`} style={{ width: `${Number(value) ? Math.max(2, Number(value) / maxActivity * 100) : 0}%` }}/></div><span className="w-6 text-right">{value}</span></div>)}
                  </div>
                </div>)}
              </div>}
            </section>
            <section className="grid gap-6 sm:grid-cols-2">
              {productLists.map(({ title, products, unitsKey, eventsKey }) => <div key={title} className="border border-wine-900/10 bg-white p-5">
                <h3 className="font-display text-xl text-wine-900">{title}</h3>
                {!products.length ? <p className="mt-4 text-sm text-ink/50">No product activity in this period.</p> : <ol className="mt-3 divide-y">{products.map((product, index) => <li key={product.productId} className="flex justify-between gap-3 py-3 text-xs"><span><span className="mr-2 text-ink/40">{index + 1}.</span>{product.name}</span><span className="shrink-0 text-right">{product[unitsKey]} units<p className="mt-1 text-[9px] text-ink/45">{product[eventsKey]} events</p></span></li>)}</ol>}
              </div>)}
            </section>
          </div>
          <section className="mt-6 border border-wine-900/10 bg-white p-5">
            <h3 className="font-display text-2xl text-wine-900">Product-wise cart activity</h3>
            <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="border-b text-[9px] uppercase tracking-widest text-ink/45"><tr><th className="py-2">Product</th><th>Add events</th><th>Units added</th><th>Remove events</th><th>Units removed</th><th>Quantity updates</th></tr></thead><tbody className="divide-y">{cartData.productActivity.map(product => <tr key={product.productId}><td className="py-3 pr-4 font-medium text-wine-900">{product.name}</td><td>{product.addEvents}</td><td>{product.unitsAdded}</td><td>{product.removeEvents}</td><td>{product.unitsRemoved}</td><td>{product.quantityUpdates}</td></tr>)}</tbody></table>{!cartData.productActivity.length && <p className="py-4 text-sm text-ink/50">No product activity in this date range.</p>}</div>
          </section>
        </>}
      </section>}
    </div>
  </main>;
}
