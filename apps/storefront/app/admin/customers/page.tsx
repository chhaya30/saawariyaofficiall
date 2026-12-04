"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowLeft, Search } from "lucide-react";
import { adminFetch, getAdminToken } from "@/lib/admin-api";

type Customer = { id: string; name: string; email: string; phone?: string | null; isActive: boolean; createdAt: string; _count?: { orders: number } };
type CustomerDetail = Customer & { orders: Array<{ id: string; orderNumber: string; status: string; grandTotal: string | number; currency: string; createdAt: string; payments: Array<{ provider: string; status: string; amount: string | number }> }> };
type PageResult = { items: Customer[]; total: number; page: number; pageSize: number };
const money = (value: string | number, currency: string) => new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(Number(value) || 0);

export default function AdminCustomersPage() {
  const [token, setToken] = useState("");
  const [items, setItems] = useState<Customer[]>([]);
  const [selected, setSelected] = useState<CustomerDetail | null>(null);
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [notice, setNotice] = useState("");

  useEffect(() => setToken(getAdminToken()), []);
  const request = useCallback((path: string) => adminFetch(path), []);
  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: "25" });
      if (submittedSearch) params.set("search", submittedSearch);
      const result = await request(`/admin/customers?${params}`) as PageResult;
      setItems(result.items); setTotal(result.total); setNotice("");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not load customers."); }
  }, [page, request, submittedSearch, token]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function searchCustomers(event: FormEvent) { event.preventDefault(); setPage(1); setSubmittedSearch(search.trim()); setSelected(null); }
  async function selectCustomer(customer: Customer) {
    try { setSelected(await request(`/admin/customers/${customer.id}`) as CustomerDetail); setNotice(""); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Could not load customer history."); }
  }

  return <main className="min-h-screen bg-[#F7F5F0] px-5 py-8 text-ink sm:px-8">
    <div className="mx-auto max-w-7xl">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs text-wine-900"><ArrowLeft size={14}/> Operations dashboard</Link>
      <header className="mt-6"><p className="text-[9px] uppercase tracking-[.2em] text-gold-500">Saawariya Studio</p><h1 className="mt-2 font-display text-4xl text-wine-950">Customers</h1><p className="mt-2 text-sm text-ink/55">Read-only customer profiles and order history. Passwords and authentication data are never returned.</p></header>
      {notice && <p role="status" className="mt-5 border bg-white p-4 text-sm">{notice}</p>}
      {!token && <p className="mt-5 border bg-white p-4 text-sm">Admin session unavailable. Please sign in again.</p>}
      <div className="mt-7 grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
        <section className="border border-wine-900/10 bg-white">
          <form onSubmit={searchCustomers} className="flex gap-2 border-b p-4"><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Name, email or phone" className="min-w-0 flex-1 border p-2.5 text-sm"/><button className="bg-wine-900 px-4 text-white" aria-label="Search customers"><Search size={16}/></button></form>
          <div className="divide-y">{items.map(customer => <button key={customer.id} onClick={() => void selectCustomer(customer)} className={`w-full p-4 text-left hover:bg-ivory-50 ${selected?.id === customer.id ? "bg-ivory-100" : ""}`}>
            <span className="block text-sm font-semibold text-wine-900">{customer.name}</span><span className="mt-1 block text-xs text-ink/55">{customer.email}{customer.phone ? ` · ${customer.phone}` : ""}</span><span className="mt-1 block text-[10px] text-ink/45">{customer._count?.orders ?? 0} orders · joined {new Date(customer.createdAt).toLocaleDateString("en-IN")}</span>
          </button>)}
            {!items.length && <p className="p-5 text-sm text-ink/50">{token ? "No customers found." : "Sign in to view customer data."}</p>}
          </div>
          <div className="flex items-center justify-between border-t p-3 text-xs"><button disabled={page <= 1} onClick={() => setPage(current => current - 1)} className="border px-3 py-2 disabled:opacity-40">Previous</button><span>Page {page} of {Math.max(1, Math.ceil(total / 25))}</span><button disabled={page * 25 >= total} onClick={() => setPage(current => current + 1)} className="border px-3 py-2 disabled:opacity-40">Next</button></div>
        </section>
        <section className="border border-wine-900/10 bg-white p-5">
          {!selected ? <p className="text-sm text-ink/55">Select a customer to review their account and order history.</p> : <>
            <h2 className="font-display text-3xl text-wine-900">{selected.name}</h2><p className="mt-2 text-sm">{selected.email}</p><p className="mt-1 text-sm text-ink/60">{selected.phone || "No phone on record"}</p><p className="mt-2 text-xs text-ink/50">{selected.isActive ? "Active account" : "Inactive account"} · Joined {new Date(selected.createdAt).toLocaleDateString("en-IN")}</p>
            <h3 className="mt-7 border-b pb-2 text-[10px] font-semibold uppercase tracking-widest text-ink/55">Order history</h3>
            <div className="divide-y">{selected.orders.map(order => <div key={order.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><div><p className="font-semibold text-wine-900">{order.orderNumber}</p><p className="mt-1 text-xs text-ink/50">{order.status.replaceAll("_", " ")} · {new Date(order.createdAt).toLocaleDateString("en-IN")}</p><p className="mt-1 text-xs text-ink/50">{order.payments.map(payment => `${payment.provider} ${payment.status}`).join(", ")}</p></div><span>{money(order.grandTotal, order.currency)}</span></div>)}
              {!selected.orders.length && <p className="py-4 text-sm text-ink/50">No orders on record.</p>}
            </div>
          </>}
        </section>
      </div>
    </div>
  </main>;
}
