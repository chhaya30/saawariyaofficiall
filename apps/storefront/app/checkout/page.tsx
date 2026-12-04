"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "@/components/store-provider";
import { formatPrice } from "@/lib/products";
import { SimplePage } from "@/components/simple-page";

const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
type RazorpayResult = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};
type RazorpayInstance = {
  open: () => void;
  on: (event: "payment.failed", handler: (event: unknown) => void) => void;
};
type OrderResponse = {
  id: string;
  orderNumber: string;
  status: string;
  grandTotal: string | number;
};
type CheckoutResponse = {
  order: OrderResponse;
  razorpay?: { keyId: string; orderId: string; amount: number; currency: string };
};
type ApiMessage = { message?: string | string[] };
type SavedAddress = {
  id: string;
  label: string | null;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

async function responseMessage(response: Response, fallback: string) {
  const data = await response.json().catch(() => undefined) as ApiMessage | undefined;
  return Array.isArray(data?.message) ? data.message.join(", ") : data?.message || fallback;
}

export default function CheckoutPage() {
  const { cart, clearCart } = useStore();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [country, setCountry] = useState("India");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [savedAddressLoading, setSavedAddressLoading] = useState(false);
  const [savedAddressMessage, setSavedAddressMessage] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "RAZORPAY">("COD");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [serverTotal, setServerTotal] = useState<number | null>(null);
  const submissionInFlight = useRef(false);
  const idempotencyKey = useRef("");
  const shippingDetailsEdited = useRef(false);
  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const hasInvalidItems = cart.some(item =>
    !item.variantId ||
    !/^[0-9a-f-]{36}$/i.test(item.product.id) ||
    !/^[0-9a-f-]{36}$/i.test(item.variantId || ""),
  );

  const selectAddress = useCallback((address: SavedAddress) => {
    setSelectedAddressId(address.id);
    setFullName(address.fullName);
    setPhone(address.phone);
    setLine1(address.line1);
    setLine2(address.line2 || "");
    setCity(address.city);
    setState(address.state);
    setPostalCode(address.postalCode);
    setCountry(address.country || "India");
  }, []);

  useEffect(() => {
    const accessToken = localStorage.getItem("saawariya_access_token");
    if (!accessToken) return;
    let cancelled = false;
    setSavedAddressLoading(true);
    void fetch(`${API}/account/addresses`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }).then(async response => {
      if (!response.ok) throw new Error(await responseMessage(response, "Saved addresses could not be loaded."));
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error("The address service returned an unexpected response.");
      if (cancelled) return;
      const addresses = data as SavedAddress[];
      setSavedAddresses(addresses);
      if (!shippingDetailsEdited.current) {
        const preferred = addresses.find(address => address.isDefault) || addresses[0];
        if (preferred) selectAddress(preferred);
      }
    }).catch(error => {
      if (!cancelled) setSavedAddressMessage(error instanceof Error ? error.message : "Saved addresses could not be loaded.");
    }).finally(() => {
      if (!cancelled) setSavedAddressLoading(false);
    });
    return () => { cancelled = true; };
  }, [selectAddress]);

  function enterNewAddress() {
    shippingDetailsEdited.current = true;
    setSelectedAddressId("");
    setFullName("");
    setPhone("");
    setLine1("");
    setLine2("");
    setCity("");
    setState("");
    setPostalCode("");
    setCountry("India");
  }

  async function showConfirmedOrder(
    order: OrderResponse,
    accessToken: string,
    confirmationMessage = "Payment confirmed by the server. Your order is placed.",
  ) {
    clearCart();
    setServerTotal(Number(order.grandTotal));
    setOrderNumber(order.orderNumber);
    idempotencyKey.current = "";
    try {
      const response = await fetch(`${API}/cart`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) {
        setMessage(`${confirmationMessage} However, your saved cart could not be cleared. Review it before starting another checkout.`);
        return;
      }
      setMessage(confirmationMessage);
    } catch {
      setMessage(`${confirmationMessage} However, your saved cart could not be cleared. Review it before starting another checkout.`);
    }
  }

  async function pollOrder(orderId: string, accessToken: string) {
    for (let attempt = 0; attempt < 12; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 2500));
      const response = await fetch(`${API}/orders/${orderId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      if (!response.ok) continue;
      const order = await response.json() as OrderResponse;
      if (order.status === "CONFIRMED") {
        await showConfirmedOrder(order, accessToken);
        return;
      }
      if (order.status === "CANCELLED") {
        idempotencyKey.current = "";
        setMessage("The order was cancelled or payment failed. You can review your orders before retrying.");
        return;
      }
    }
    setMessage("Payment is not yet confirmed. Check My Orders before trying again.");
  }

  async function cancelUnpaidOrder(orderId: string, accessToken: string) {
    const response = await fetch(`${API}/orders/${orderId}/cancel`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) {
      await pollOrder(orderId, accessToken);
      return;
    }
    idempotencyKey.current = "";
    setMessage("Checkout was cancelled. No payment was confirmed.");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submissionInFlight.current) return;
    setMessage("");

    const accessToken = localStorage.getItem("saawariya_access_token");
    if (!accessToken) {
      setMessage("Please sign in before checkout.");
      return;
    }
    if (!cart.length) {
      setMessage("Your bag is empty.");
      return;
    }
    if (hasInvalidItems) {
      setMessage("Some bag items are demo products or have no active database variant. Remove them and add products from the live catalogue before checkout.");
      return;
    }

    submissionInFlight.current = true;
    setBusy(true);
    let order: OrderResponse | undefined;
    let modalOpened = false;
    try {
      idempotencyKey.current ||= crypto.randomUUID();
      const response = await fetch(`${API}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          items: cart.map(item => ({ variantId: item.variantId, quantity: item.quantity })),
          shippingAddress: { fullName, phone, line1, line2: line2 || undefined, city, state, postalCode, country },
          paymentMethod,
          idempotencyKey: idempotencyKey.current,
        }),
      });
      if (!response.ok) throw new Error(await responseMessage(response, "Checkout failed"));
      const data = await response.json() as CheckoutResponse;
      order = data.order;

      if (paymentMethod === "RAZORPAY" && data.order.status === "CONFIRMED") {
        await showConfirmedOrder(data.order, accessToken);
        return;
      }
      if (paymentMethod === "COD") {
        if (data.order.status !== "CONFIRMED") {
          throw new Error("COD order confirmation is not complete. Check My Orders before retrying.");
        }
        await showConfirmedOrder(data.order, accessToken, "Your cash-on-delivery order has been created.");
        return;
      }

      const razorpay = data.razorpay;
      if (!razorpay?.keyId || !razorpay.orderId) {
        throw new Error("Payment provider order was not initialized. Check API configuration.");
      }
      if (!window.Razorpay) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://checkout.razorpay.com/v1/checkout.js";
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Could not load Razorpay checkout script"));
          document.body.appendChild(script);
        });
      }
      if (!window.Razorpay) throw new Error("Razorpay checkout is unavailable");

      let verificationStarted = false;
      const instance = new window.Razorpay({
        key: razorpay.keyId,
        order_id: razorpay.orderId,
        amount: razorpay.amount,
        currency: razorpay.currency,
        name: "Saawariya",
        description: "Ethnic wear order",
        prefill: { name: fullName, contact: phone },
        theme: { color: "#641d31" },
        handler: async (result: RazorpayResult) => {
          verificationStarted = true;
          setBusy(true);
          setMessage("Verifying payment with Razorpay…");
          try {
            const verification = await fetch(`${API}/payments/razorpay/verify`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
              body: JSON.stringify(result),
            });
            if (!verification.ok) throw new Error(await responseMessage(verification, "Payment verification failed"));
            const verified = await verification.json() as { status: string };
            if (verified.status === "RECONCILIATION_REQUIRED") {
              setMessage("Razorpay confirmed payment, but checkout could not be completed because the inventory reservation expired. Do not retry payment; contact support for reconciliation.");
              return;
            }
            if (verified.status === "CAPTURED") {
              const orderResponse = await fetch(`${API}/orders/${data.order.id}`, {
                headers: { Authorization: `Bearer ${accessToken}` },
                cache: "no-store",
              });
              if (orderResponse.ok) {
                const confirmedOrder = await orderResponse.json() as OrderResponse;
                if (confirmedOrder.status === "CONFIRMED") {
                  await showConfirmedOrder(confirmedOrder, accessToken);
                  return;
                }
              }
            }
            await pollOrder(data.order.id, accessToken);
          } catch (error) {
            setMessage(error instanceof Error ? error.message : "Payment verification failed. Check My Orders before retrying.");
          } finally {
            setBusy(false);
            submissionInFlight.current = false;
          }
        },
        modal: {
          ondismiss: async () => {
            if (verificationStarted) return;
            setBusy(true);
            try {
              await cancelUnpaidOrder(data.order.id, accessToken);
            } catch {
              setMessage("Could not confirm checkout cancellation. Check My Orders before trying again.");
            } finally {
              setBusy(false);
              submissionInFlight.current = false;
            }
          },
        },
      });
      instance.on("payment.failed", () => {
        setMessage("That payment attempt did not complete. You can retry it in the Razorpay window or close checkout.");
      });
      instance.open();
      modalOpened = true;
    } catch (error) {
      if (order && paymentMethod === "RAZORPAY" && !modalOpened) {
        try {
          await cancelUnpaidOrder(order.id, accessToken);
        } catch {
          setMessage("Payment setup did not complete. Check My Orders before retrying.");
        }
      } else {
        setMessage(error instanceof Error ? error.message : "Unable to complete checkout.");
      }
    } finally {
      if (!modalOpened) {
        setBusy(false);
        submissionInFlight.current = false;
      }
    }
  }

  return (
    <SimplePage
      eyebrow="Almost yours"
      title="A thoughtful checkout."
      description="Your order total is calculated by the server. Payment is confirmed only after verified server-side processing."
    >
      <div className="mt-10 grid gap-8 md:grid-cols-[1.2fr_.8fr]">
        <form onSubmit={submit} className="space-y-5">
          <div className="border border-wine-900/10 p-5">
            <h2 className="font-display text-2xl text-wine-900">Delivery details</h2>
            {savedAddressLoading && <p className="mt-3 text-xs text-ink/55" role="status">Loading your saved addresses…</p>}
            {savedAddressMessage && <p className="mt-3 text-xs text-red-800" role="status">{savedAddressMessage}</p>}
            {savedAddresses.length > 0 && <fieldset className="mt-4 space-y-2">
              <legend className="mb-2 text-xs font-medium text-ink/70">Choose a saved address or enter another</legend>
              {savedAddresses.map(address => <label key={address.id} className={`flex cursor-pointer gap-3 border p-3 text-sm ${selectedAddressId === address.id ? "border-wine-900 bg-wine-900/[.03]" : "border-wine-900/10"}`}>
                <input type="radio" name="saved-address" checked={selectedAddressId === address.id} onChange={() => selectAddress(address)} className="mt-1"/>
                <span className="min-w-0">
                  <span className="block font-medium text-wine-900">{address.label || address.fullName}{address.isDefault ? " · Default" : ""}</span>
                  <span className="mt-1 block text-xs leading-5 text-ink/60">{address.fullName}, {address.phone}<br/>{address.line1}{address.line2 ? `, ${address.line2}` : ""}, {address.city}, {address.state} {address.postalCode}, {address.country}</span>
                </span>
              </label>)}
              <label className={`flex cursor-pointer items-center gap-3 border p-3 text-sm ${selectedAddressId === "" ? "border-wine-900 bg-wine-900/[.03]" : "border-wine-900/10"}`}>
                <input type="radio" name="saved-address" checked={selectedAddressId === ""} onChange={enterNewAddress}/>
                Enter a different address
              </label>
            </fieldset>}
            {!selectedAddressId && <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <input required value={fullName} onChange={event => { shippingDetailsEdited.current = true; setFullName(event.target.value); }} placeholder="Full name" className="border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/>
              <input required value={phone} onChange={event => { shippingDetailsEdited.current = true; setPhone(event.target.value); }} placeholder="Phone number" className="border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/>
              <input required value={postalCode} onChange={event => { shippingDetailsEdited.current = true; setPostalCode(event.target.value); }} placeholder="Pincode" className="border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/>
              <input required value={city} onChange={event => { shippingDetailsEdited.current = true; setCity(event.target.value); }} placeholder="City" className="border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/>
              <input required value={state} onChange={event => { shippingDetailsEdited.current = true; setState(event.target.value); }} placeholder="State" className="border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/>
              <input required value={line1} onChange={event => { shippingDetailsEdited.current = true; setLine1(event.target.value); }} placeholder="Address line" className="border border-wine-900/15 bg-transparent px-3 py-3 text-sm sm:col-span-2"/>
              <input value={line2} onChange={event => { shippingDetailsEdited.current = true; setLine2(event.target.value); }} placeholder="Apartment / landmark (optional)" className="border border-wine-900/15 bg-transparent px-3 py-3 text-sm sm:col-span-2"/>
            </div>}
          </div>

          <div className="border border-wine-900/10 p-5">
            <h2 className="font-display text-2xl text-wine-900">Payment method</h2>
            <label className="mt-4 flex cursor-pointer gap-3 border p-4 text-sm">
              <input type="radio" checked={paymentMethod === "COD"} onChange={() => setPaymentMethod("COD")}/>
              Cash on delivery
            </label>
            <label className="mt-2 flex cursor-pointer gap-3 border p-4 text-sm">
              <input type="radio" checked={paymentMethod === "RAZORPAY"} onChange={() => setPaymentMethod("RAZORPAY")}/>
              Pay online with Razorpay
            </label>
          </div>

          <button disabled={busy || cart.length === 0} className="w-full bg-wine-900 px-5 py-4 text-[10px] font-semibold uppercase tracking-widest text-white disabled:opacity-50">
            {busy ? "Processing…" : paymentMethod === "COD" ? "Place COD order" : "Continue to secure payment"}
          </button>
          {message && (
            <p role="status" className="border border-wine-900/15 p-4 text-sm text-wine-900">
              {message}
              {orderNumber && <span className="mt-2 block">Order reference: <strong>{orderNumber}</strong></span>}
              {serverTotal !== null && <span className="mt-1 block">Server-confirmed order total: <strong>{formatPrice(serverTotal)}</strong></span>}
              {orderNumber && <Link className="mt-2 inline-block underline" href="/orders">View my orders</Link>}
            </p>
          )}
        </form>

        <aside className="h-fit bg-ivory-100 p-5">
          <h2 className="font-display text-2xl text-wine-900">Your order</h2>
          {cart.map(item => (
            <div key={item.key} className="mt-4 flex justify-between gap-4 text-sm">
              <span>{item.product.name} × {item.quantity}</span>
              <span className="whitespace-nowrap">{formatPrice(item.product.price * item.quantity)}</span>
            </div>
          ))}
          <div className="mt-5 flex justify-between border-t border-wine-900/10 pt-4 text-sm">
            <span className="text-ink/60">Bag subtotal estimate</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          <p className="mt-3 text-xs leading-5 text-ink/50">
            Final shipping, price and inventory are calculated and reserved by the server. Payment is not considered complete until Razorpay confirms it to the backend.
          </p>
        </aside>
      </div>
    </SimplePage>
  );
}
