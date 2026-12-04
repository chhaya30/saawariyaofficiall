"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SimplePage } from "@/components/simple-page";
import { formatPrice } from "@/lib/products";

const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");

type OrderDetails = {
  id: string;
  orderNumber: string;
  status: string;
  subtotal: string | number;
  discountTotal: string | number;
  shippingTotal: string | number;
  taxTotal: string | number;
  grandTotal: string | number;
  currency: string;
  shippingAddress: {
    fullName?: string;
    phone?: string;
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  createdAt: string;
  items: Array<{
    id: string;
    productName: string;
    sku: string | null;
    quantity: number;
    unitPrice: string | number;
    lineTotal: string | number;
  }>;
  payments: Array<{
    provider: string;
    status: string;
    amount: string | number;
    currency: string;
  }>;
};

async function responseMessage(response: Response, fallback: string) {
  const data = await response.json().catch(() => undefined) as { message?: string | string[] } | undefined;
  return Array.isArray(data?.message) ? data.message.join(", ") : data?.message || fallback;
}

export default function OrderDetailsPage() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const [order, setOrder] = useState<OrderDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const accessToken = localStorage.getItem("saawariya_access_token");
    if (!accessToken) {
      setMessage("Sign in to view this order.");
      setLoading(false);
      return;
    }

    let cancelled = false;
    void fetch(`${API}/orders/${encodeURIComponent(orderId)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }).then(async response => {
      if (!response.ok) throw new Error(await responseMessage(response, "Could not load this order."));
      const data = await response.json() as OrderDetails;
      if (!cancelled) setOrder(data);
    }).catch(error => {
      if (!cancelled) setMessage(error instanceof Error ? error.message : "Could not load this order.");
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => { cancelled = true; };
  }, [orderId]);

  return <SimplePage eyebrow="Order details" title={order ? `${order.orderNumber}.` : "Your order."} description="Review the products, payment state and current order progress from your account.">
    <div className="mt-8 max-w-3xl">
      {loading && <p role="status" className="border border-wine-900/10 p-5 text-sm">Loading order details…</p>}
      {!loading && message && <div role="alert" className="border border-wine-900/10 p-5 text-sm">
        <p>{message}</p>
        <Link href="/account" className="mt-3 inline-block text-wine-900 underline underline-offset-4">Sign in to your account</Link>
      </div>}
      {order && <>
        <section className="border border-wine-900/10 bg-white/50 p-5">
          <div className="flex flex-wrap justify-between gap-4">
            <div>
              <p className="text-[9px] uppercase tracking-widest text-gold-500">Order placed</p>
              <p className="mt-1 text-sm text-ink/70">{new Date(order.createdAt).toLocaleString("en-IN")}</p>
            </div>
            <div className="text-right">
              <p className="text-[9px] uppercase tracking-widest text-gold-500">Current status</p>
              <p className="mt-1 font-semibold text-wine-900">{order.status.replaceAll("_", " ")}</p>
            </div>
          </div>
          <p className="mt-4 border-t border-wine-900/10 pt-4 text-xs leading-5 text-ink/60">This is the latest order status available from Saawariya. Courier tracking events and delivery estimates are not available in the current service.</p>
        </section>

        <section className="mt-5 border border-wine-900/10 bg-white/50 p-5">
          <h2 className="font-display text-2xl text-wine-900">Items in this order</h2>
          <div className="mt-3 divide-y divide-wine-900/10">
            {order.items.map(item => <article key={item.id} className="flex flex-wrap justify-between gap-3 py-4 text-sm">
              <div>
                <h3 className="font-medium text-ink">{item.productName}</h3>
                <p className="mt-1 text-xs text-ink/55">Quantity {item.quantity}{item.sku ? ` · SKU ${item.sku}` : ""}</p>
                <p className="mt-1 text-xs text-ink/55">{formatPrice(Number(item.unitPrice))} each</p>
              </div>
              <p className="font-medium text-wine-900">{formatPrice(Number(item.lineTotal))}</p>
            </article>)}
          </div>
          <dl className="ml-auto mt-3 max-w-xs space-y-2 border-t border-wine-900/10 pt-4 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-ink/60">Subtotal</dt><dd>{formatPrice(Number(order.subtotal))}</dd></div>
            {Number(order.discountTotal) > 0 && <div className="flex justify-between gap-4"><dt className="text-ink/60">Discount</dt><dd>−{formatPrice(Number(order.discountTotal))}</dd></div>}
            <div className="flex justify-between gap-4"><dt className="text-ink/60">Shipping</dt><dd>{formatPrice(Number(order.shippingTotal))}</dd></div>
            {Number(order.taxTotal) > 0 && <div className="flex justify-between gap-4"><dt className="text-ink/60">Tax</dt><dd>{formatPrice(Number(order.taxTotal))}</dd></div>}
            <div className="flex justify-between gap-4 border-t border-wine-900/10 pt-3 font-semibold text-wine-900"><dt>Total</dt><dd>{formatPrice(Number(order.grandTotal))}</dd></div>
          </dl>
        </section>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <section className="border border-wine-900/10 p-5">
            <h2 className="font-display text-2xl text-wine-900">Delivery address</h2>
            <p className="mt-3 text-sm leading-6 text-ink/70">
              {order.shippingAddress.fullName}<br/>
              {order.shippingAddress.phone}<br/>
              {order.shippingAddress.line1}{order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ""}<br/>
              {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}<br/>
              {order.shippingAddress.country}
            </p>
          </section>
          <section className="border border-wine-900/10 p-5">
            <h2 className="font-display text-2xl text-wine-900">Payment</h2>
            {order.payments.length ? order.payments.map((payment, index) => <p key={`${payment.provider}-${index}`} className="mt-3 text-sm leading-6 text-ink/70">{payment.provider} · {payment.status.replaceAll("_", " ")}<br/>{formatPrice(Number(payment.amount))} {payment.currency}</p>) : <p className="mt-3 text-sm text-ink/55">No payment record is available for this order.</p>}
          </section>
        </div>
      </>}
      <Link href="/orders" className="mt-6 inline-block text-xs text-wine-900 underline underline-offset-4">Back to all orders</Link>
    </div>
  </SimplePage>;
}
