"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowLeft, RefreshCw, Search } from "lucide-react";
import { adminFetch, getAdminToken } from "@/lib/admin-api";

type Customer = { id: string; name: string; email: string; phone?: string | null };
type Payment = { provider: string; status: string; amount: string | number; currency: string };
type OrderSummary = {
  id: string; orderNumber: string; status: string; grandTotal: string | number; currency: string;
  createdAt: string; user: Customer; items: Array<{ productName: string; quantity: number; lineTotal: string | number }>;
  payments: Payment[];
};
type OrderDetail = Omit<OrderSummary, "items"> & {
  subtotal: string | number; discountTotal: string | number; shippingTotal: string | number; taxTotal: string | number;
  shippingAddress: Record<string, string>;
  items: Array<{ productName: string; sku: string | null; quantity: number; unitPrice: string | number; lineTotal: string | number }>;
};
type PageResult = { items: OrderSummary[]; total: number; page: number; pageSize: number };
type ReconciliationPayment = {
  id: string; provider: string; providerPaymentId: string | null; amount: string | number; currency: string;
  updatedAt: string; reasons: Array<"RECONCILIATION_REQUIRED" | "ORDER_CANCELLED">;
  order: { id: string; orderNumber: string; status: string; grandTotal: string | number; currency: string; user: { name: string; email: string } };
};
const money = (value: number | string, currency = "INR") => new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(value) || 0);

export default function AdminOrdersPage() {
  const [token, setToken] = useState("");
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [reconciliationPayments, setReconciliationPayments] = useState<ReconciliationPayment[]>([]);
  const [reconciliationMessage, setReconciliationMessage] = useState("Loading captured payments requiring review.");
  const [selected, setSelected] = useState<OrderDetail | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [message, setMessage] = useState("Loading orders for the verified admin session.");
  const [busy, setBusy] = useState(false);

  useEffect(() => setToken(getAdminToken()), []);
  const request = useCallback((path: string, init: RequestInit = {}) => adminFetch(path, init), []);

  const refresh = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: "25" });
      if (search.trim()) params.set("search", search.trim());
      if (status) params.set("status", status);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const result = await request(`/admin/orders?${params}`) as PageResult;
      setOrders(result.items); setTotal(result.total);
      setMessage(result.items.length ? "" : "No customer orders match these filters.");
      if (selectedId) {
        const detail = await request(`/admin/orders/${selectedId}`) as OrderDetail;
        setSelected(detail);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load orders.");
    }
    try {
      const reconciliation = await request("/admin/orders/reconciliation") as ReconciliationPayment[];
      setReconciliationPayments(reconciliation);
      setReconciliationMessage(reconciliation.length ? "" : "No captured payments need reconciliation.");
    } catch (error) {
      setReconciliationMessage(error instanceof Error ? error.message : "Could not load payments needing reconciliation.");
    } finally { setBusy(false); }
  }, [from, page, request, search, selectedId, status, to, token]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function applyFilters(event: FormEvent) { event.preventDefault(); setPage(1); }
  async function openOrder(id: string) {
    try { setSelected(await request(`/admin/orders/${id}`) as OrderDetail); setSelectedId(id); setMessage(""); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not load order details."); }
  }
  async function updateStatus(next: "PROCESSING" | "SHIPPED" | "DELIVERED") {
    if (!selected) return;
    setBusy(true);
    try { await request(`/admin/orders/${selected.id}/status`, { method: "PATCH", body: JSON.stringify({ status: next }) }); setMessage(`Order status updated to ${next.toLowerCase()}.`); await refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not update order status."); }
    finally { setBusy(false); }
  }
  async function cancelOrder() {
    if (!selected || !window.confirm("Cancel this order? Captured online payments cannot be cancelled here and need manual refund reconciliation.")) return;
    setBusy(true);
    try { await request(`/admin/orders/${selected.id}/cancel`, { method: "PATCH" }); setMessage("Order cancelled under the existing cancellation and stock-release rules."); await refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not cancel order."); }
    finally { setBusy(false); }
  }

  const nextStatus: Record<string, "PROCESSING" | "SHIPPED" | "DELIVERED" | undefined> = { CONFIRMED: "PROCESSING", PROCESSING: "SHIPPED", SHIPPED: "DELIVERED" };
  const address = selected?.shippingAddress;

  return <main className="min-h-screen bg-[#F7F5F0] px-5 py-8 text-ink sm:px-8">
    <div className="mx-auto max-w-7xl">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs text-wine-900"><ArrowLeft size={14}/> Operations dashboard</Link>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[9px] uppercase tracking-[.2em] text-gold-500">Saawariya Studio</p><h1 className="mt-2 font-display text-4xl text-wine-950">Customer orders</h1><p className="mt-2 text-sm text-ink/55">Filter orders, view customer and delivery details, and advance fulfillment safely.</p></div><button onClick={() => void refresh()} disabled={!token || busy} className="inline-flex items-center gap-2 border border-wine-900/20 px-4 py-2 text-xs disabled:opacity-50"><RefreshCw size={14} className={busy ? "animate-spin" : ""}/> Refresh</button></div>
      {message && <p role="status" className="mt-5 border border-wine-900/10 bg-white p-4 text-sm">{message}</p>}
      {!token && <p className="mt-5 text-sm">Admin session unavailable. Please sign in again.</p>}
      {token && <section className="mt-6 border border-amber-900/20 bg-amber-50/60 p-5">
        <h2 className="font-display text-2xl text-wine-900">Captured payments needing reconciliation</h2>
        <p className="mt-1 text-xs text-ink/60">Manual review only. No refunds are issued from this list.</p>
        {reconciliationMessage && <p role="status" className="mt-4 text-sm">{reconciliationMessage}</p>}
        <div className="mt-3 grid gap-3 md:grid-cols-2">{reconciliationPayments.map(payment => <article key={payment.id} className="border border-amber-900/15 bg-white p-4">
          <div className="flex flex-wrap justify-between gap-2"><button type="button" onClick={() => void openOrder(payment.order.id)} className="font-semibold text-wine-900 underline">{payment.order.orderNumber}</button><span className="text-sm font-semibold">{money(payment.amount, payment.currency)}</span></div>
          <p className="mt-2 text-xs text-ink/60">{payment.order.status.replaceAll("_", " ")} · {payment.provider} · {payment.providerPaymentId || "Provider payment ID unavailable"}</p>
          <p className="mt-1 text-xs text-ink/60">{payment.order.user.name} · {payment.order.user.email}</p>
          <ul className="mt-3 list-disc pl-5 text-xs text-red-800">{payment.reasons.map(reason => <li key={reason}>{reason === "ORDER_CANCELLED" ? "Order was cancelled after payment capture" : "Payment is flagged for reconciliation"}</li>)}</ul>
        </article>)}</div>
      </section>}
      {token && <div className="mt-6 grid gap-6 xl:grid-cols-[.9fr_1.1fr]">
        <section className="h-fit border border-wine-900/10 bg-white">
          <form onSubmit={applyFilters} className="grid gap-2 border-b p-4 sm:grid-cols-2">
            <label className="text-[10px] text-ink/55 sm:col-span-2">Order, customer name or email<input value={search} onChange={event => setSearch(event.target.value)} className="mt-1 w-full border p-2.5 text-xs"/></label>
            <label className="text-[10px] text-ink/55">Status<select value={status} onChange={event => setStatus(event.target.value)} className="mt-1 w-full border bg-white p-2.5 text-xs"><option value="">All statuses</option>{["PENDING", "PAYMENT_PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"].map(item => <option key={item}>{item}</option>)}</select></label>
            <label className="text-[10px] text-ink/55">From<input type="date" value={from} onChange={event => setFrom(event.target.value)} className="mt-1 w-full border p-2.5 text-xs"/></label>
            <label className="text-[10px] text-ink/55">To<input type="date" value={to} onChange={event => setTo(event.target.value)} className="mt-1 w-full border p-2.5 text-xs"/></label>
            <button className="mt-auto flex items-center justify-center gap-2 bg-wine-900 p-2.5 text-xs text-white"><Search size={14}/> Apply filters</button>
          </form>
          <div className="divide-y">{orders.map(order => <button key={order.id} onClick={() => void openOrder(order.id)} className={`w-full p-4 text-left hover:bg-ivory-50 ${selected?.id === order.id ? "bg-ivory-100" : ""}`}>
            <span className="flex justify-between gap-3"><span className="text-sm font-semibold text-wine-900">{order.orderNumber}</span><span className="text-xs">{money(order.grandTotal, order.currency)}</span></span>
            <span className="mt-1 block text-xs text-ink/55">{order.status.replaceAll("_", " ")} · {new Date(order.createdAt).toLocaleString("en-IN")}</span>
            <span className="mt-1 block text-xs text-ink/50">{order.user.name} · {order.items.length} line item(s)</span>
            <span className="mt-1 block text-xs text-ink/50">Payment: {order.payments.map(payment => `${payment.provider} ${payment.status}`).join(", ") || "none"}</span>
          </button>)}</div>
          <div className="flex items-center justify-between border-t p-3 text-xs"><button disabled={page <= 1} onClick={() => setPage(current => current - 1)} className="border px-3 py-2 disabled:opacity-40">Previous</button><span>{total} orders · page {page} / {Math.max(1, Math.ceil(total / 25))}</span><button disabled={page * 25 >= total} onClick={() => setPage(current => current + 1)} className="border px-3 py-2 disabled:opacity-40">Next</button></div>
        </section>
        <section className="border border-wine-900/10 bg-white p-5">
          {!selected ? <p className="text-sm text-ink/55">Select an order to review purchased items, customer, shipping and payment state.</p> : <>
            <div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-display text-2xl text-wine-900">{selected.orderNumber}</h2><p className="mt-1 text-xs text-ink/50">{selected.status.replaceAll("_", " ")}</p></div><p className="font-semibold">{money(selected.grandTotal, selected.currency)}</p></div>
            <h3 className="mt-5 text-[10px] font-semibold uppercase tracking-widest text-ink/55">Customer</h3><p className="mt-2 text-sm">{selected.user.name} · {selected.user.email}{selected.user.phone ? ` · ${selected.user.phone}` : ""}</p>
            <h3 className="mt-5 text-[10px] font-semibold uppercase tracking-widest text-ink/55">Items</h3><div className="mt-2 divide-y border-y">{selected.items.map((item, index) => <div key={`${item.sku}-${index}`} className="flex justify-between gap-3 py-3 text-sm"><span>{item.productName} · {item.sku || "No SKU"} × {item.quantity}</span><span>{money(item.lineTotal, selected.currency)}</span></div>)}</div>
            <h3 className="mt-5 text-[10px] font-semibold uppercase tracking-widest text-ink/55">Shipping address</h3><address className="mt-2 whitespace-pre-line text-sm not-italic leading-6 text-ink/70">{address ? [address.fullName, address.phone, address.line1, address.line2, [address.city, address.state, address.postalCode].filter(Boolean).join(", "), address.country].filter(Boolean).join("\n") : "Address unavailable"}</address>
            <h3 className="mt-5 text-[10px] font-semibold uppercase tracking-widest text-ink/55">Payment status (separate from fulfillment)</h3><p className="mt-2 text-sm">{selected.payments.map(payment => `${payment.provider} — ${payment.status} (${money(payment.amount, payment.currency)})`).join(", ") || "No payment record"}</p>
            <div className="mt-6 flex flex-wrap gap-2">{nextStatus[selected.status] && <button disabled={busy} onClick={() => void updateStatus(nextStatus[selected.status]!)} className="bg-wine-900 px-4 py-3 text-xs uppercase tracking-widest text-white disabled:opacity-50">Mark {nextStatus[selected.status]?.toLowerCase()}</button>}{["PENDING", "PAYMENT_PENDING", "CONFIRMED"].includes(selected.status) && <button disabled={busy} onClick={() => void cancelOrder()} className="border border-red-900/20 px-4 py-3 text-xs uppercase tracking-widest text-red-800 disabled:opacity-50">Cancel eligible order</button>}</div>
          </>}
        </section>
      </div>}
    </div>
  </main>;
}
