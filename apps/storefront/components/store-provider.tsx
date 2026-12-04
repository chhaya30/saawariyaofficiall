"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Product } from "@/lib/products";

type CartEntry = { key: string; product: Product; quantity: number; variantId?: string };
type GuestActivityType = "ADD_TO_CART" | "REMOVE_FROM_CART" | "CART_QUANTITY_UPDATED";
type GuestActivityEvent = {
  eventKey: string;
  anonymousCartId: string;
  eventType: GuestActivityType;
  productId?: string;
  variantId?: string;
  quantity?: number;
  previousQuantity?: number;
  itemCount: number;
  occurredAt: string;
};
type StoreContextValue = {
  bagCount: number;
  cart: CartEntry[];
  wishlist: string[];
  addToBag: (product: Product, quantity?: number) => void;
  removeFromBag: (key: string) => void;
  setQuantity: (key: string, quantity: number) => void;
  toggleWishlist: (id: string) => void;
  clearCart: () => void;
};
type ApiCartItem = {
  id: string;
  productId: string;
  variantId?: string | null;
  quantity: number;
  product?: {
    id?: string;
    slug?: string;
    name?: string;
    category?: { name?: string } | null;
    basePrice?: number | string;
    description?: string;
    media?: Array<{ url?: string }>;
  };
  variant?: { id?: string; price?: number | string | null; color?: string | null } | null;
};

const StoreContext = createContext<StoreContextValue | null>(null);
const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");
const ANONYMOUS_CART_KEY = "saawariya_anonymous_cart_id";
const GUEST_ACTIVITY_QUEUE_KEY = "saawariya_cart_activity_queue";

function token() {
  if (typeof window === "undefined") return "";
  return localStorage.getItem("saawariya_access_token") || "";
}

function activeUserId() {
  if (!token()) return null;
  try {
    const user: unknown = JSON.parse(localStorage.getItem("saawariya_user") || "null");
    if (typeof user === "object" && user !== null && "id" in user && typeof user.id === "string") {
      return user.id;
    }
    return null;
  } catch {
    return null;
  }
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function getAnonymousCartId(rotate = false) {
  if (typeof window === "undefined") return "";
  const existing = localStorage.getItem(ANONYMOUS_CART_KEY);
  if (!rotate && isUuid(existing)) return existing;
  const id = crypto.randomUUID();
  localStorage.setItem(ANONYMOUS_CART_KEY, id);
  return id;
}

function storageKey(name: "cart" | "wishlist", userId: string | null) {
  return `saawariya_${name}${userId ? `_${userId}` : ""}`;
}

function readStored<T>(name: "cart" | "wishlist", userId: string | null): T[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey(name, userId)) || "[]");
    return Array.isArray(value) ? value as T[] : [];
  } catch {
    return [];
  }
}

function readActivityQueue(): GuestActivityEvent[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(GUEST_ACTIVITY_QUEUE_KEY) || "[]");
    return Array.isArray(value) ? value as GuestActivityEvent[] : [];
  } catch {
    return [];
  }
}

function reportBackgroundFailure(action: string, error: unknown) {
  console.warn(`Saawariya ${action} could not be synchronized. It will be retried when possible.`, error);
}

async function flushGuestActivity() {
  if (typeof window === "undefined") return;
  const queue = readActivityQueue();
  if (!queue.length) return;
  const batch = queue.slice(0, 100);
  try {
    const response = await fetch(`${API}/cart/activity/guest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: batch }),
    });
    if (!response.ok) {
      throw new Error(`Activity endpoint returned ${response.status}`);
    }
    const sentKeys = new Set(batch.map(event => event.eventKey));
    const remaining = readActivityQueue().filter(event => !sentKeys.has(event.eventKey));
    localStorage.setItem(GUEST_ACTIVITY_QUEUE_KEY, JSON.stringify(remaining));
  } catch (error) {
    reportBackgroundFailure("guest cart activity", error);
  }
}

function recordGuestActivity(
  input: Omit<GuestActivityEvent, "eventKey" | "anonymousCartId" | "occurredAt"> & { product?: Product },
) {
  try {
    const anonymousCartId = getAnonymousCartId();
    const productId = isUuid(input.product?.id) ? input.product.id : undefined;
    const variantId = productId && isUuid(input.product?.variantId) ? input.product.variantId : undefined;
    const event: GuestActivityEvent = {
      eventKey: crypto.randomUUID(),
      anonymousCartId,
      eventType: input.eventType,
      ...(productId ? { productId } : {}),
      ...(variantId ? { variantId } : {}),
      ...(input.quantity === undefined ? {} : { quantity: input.quantity }),
      ...(input.previousQuantity === undefined ? {} : { previousQuantity: input.previousQuantity }),
      itemCount: input.itemCount,
      occurredAt: new Date().toISOString(),
    };
    const queue = readActivityQueue();
    queue.push(event);
    localStorage.setItem(GUEST_ACTIVITY_QUEUE_KEY, JSON.stringify(queue));
    void flushGuestActivity();
  } catch (error) {
    reportBackgroundFailure("guest cart activity", error);
  }
}

function countItems(items: CartEntry[]) {
  return items.reduce((total, item) => total + item.quantity, 0);
}

async function mergeGuestCartIfNeeded(accessToken: string) {
  const anonymousCartId = localStorage.getItem(ANONYMOUS_CART_KEY);
  if (!isUuid(anonymousCartId)) return;

  const guestCart = readStored<CartEntry>("cart", null);
  const mergeable = guestCart.filter(item => isUuid(item.product?.id) && isUuid(item.variantId));
  const pendingActivity = readActivityQueue().some(event => event.anonymousCartId === anonymousCartId);
  if (!mergeable.length && !pendingActivity) return;

  const response = await fetch(`${API}/cart/merge-guest`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({
      anonymousCartId,
      items: mergeable.map(item => ({
        productId: item.product.id,
        variantId: item.variantId,
        quantity: item.quantity,
      })),
    }),
  });
  if (!response.ok) {
    const error = new Error(`Guest cart merge endpoint returned ${response.status}`);
    reportBackgroundFailure("guest cart merge", error);
    return;
  }

  const mergedKeys = new Set(mergeable.map(item => item.key));
  localStorage.setItem(
    storageKey("cart", null),
    JSON.stringify(guestCart.filter(item => !mergedKeys.has(item.key))),
  );
  getAnonymousCartId(true);
  await flushGuestActivity();
}

function reportRequestFailure(action: string, response: Response) {
  if (!response.ok) throw new Error(`${action} returned ${response.status}`);
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [authVersion, setAuthVersion] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    const currentUserId = activeUserId();
    userIdRef.current = currentUserId;
    setUserId(currentUserId);
    setCart(readStored<CartEntry>("cart", currentUserId));
    setWishlist(readStored<string>("wishlist", currentUserId));
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) localStorage.setItem(storageKey("cart", userId), JSON.stringify(cart));
  }, [cart, ready, userId]);

  useEffect(() => {
    if (ready) localStorage.setItem(storageKey("wishlist", userId), JSON.stringify(wishlist));
  }, [wishlist, ready, userId]);

  useEffect(() => {
    const changed = () => {
      const previousUserId = userIdRef.current;
      const currentUserId = activeUserId();
      userIdRef.current = currentUserId;
      if (previousUserId && !currentUserId) getAnonymousCartId(true);
      setUserId(currentUserId);
      setCart(readStored<CartEntry>("cart", currentUserId));
      setWishlist(readStored<string>("wishlist", currentUserId));
      setAuthVersion(version => version + 1);
    };
    window.addEventListener("saawariya-auth-changed", changed);
    return () => window.removeEventListener("saawariya-auth-changed", changed);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const retry = () => void flushGuestActivity();
    window.addEventListener("online", retry);
    const interval = window.setInterval(retry, 30_000);
    retry();
    return () => {
      window.removeEventListener("online", retry);
      window.clearInterval(interval);
    };
  }, [ready]);

  useEffect(() => {
    if (!ready || !userId) return;
    const accessToken = token();
    if (!accessToken) return;
    let cancelled = false;
    void (async () => {
      await mergeGuestCartIfNeeded(accessToken);
      const headers = { Authorization: `Bearer ${accessToken}` };
      const [cartResponse, wishlistResponse] = await Promise.all([
        fetch(`${API}/cart`, { headers, cache: "no-store" }),
        fetch(`${API}/wishlist`, { headers, cache: "no-store" }),
      ]);
      if (cancelled) return;
      if ((cartResponse.status === 401 || wishlistResponse.status === 401) && token() === accessToken) {
        localStorage.removeItem("saawariya_access_token");
        localStorage.removeItem("saawariya_user");
        window.dispatchEvent(new Event("saawariya-auth-changed"));
        return;
      }
      reportRequestFailure("Cart request", cartResponse);
      reportRequestFailure("Wishlist request", wishlistResponse);
      const [cartData, wishlistData] = await Promise.all([
        cartResponse.json() as Promise<{ items?: ApiCartItem[] }>,
        wishlistResponse.json() as Promise<Array<{ productId: string }>>,
      ]);
      if (cancelled) return;
      if (Array.isArray(cartData.items)) {
        setCart(cartData.items.map(entry => {
          const productData = entry.product || {};
          const variant = entry.variant;
          const product: Product = {
            id: productData.id || entry.productId,
            slug: productData.slug,
            name: productData.name || "Product",
            category: productData.category?.name || "Occasion Wear",
            price: Number(variant?.price ?? productData.basePrice) || 0,
            color: variant?.color || "Signature palette",
            image: productData.media?.[0]?.url || "",
            description: productData.description || "Thoughtfully designed Indian occasionwear.",
            variantId: variant?.id || entry.variantId || undefined,
          };
          return {
            key: `${product.id}:${variant?.id || entry.variantId || "default"}`,
            product,
            quantity: entry.quantity,
            variantId: variant?.id || entry.variantId || undefined,
          };
        }));
      }
      if (Array.isArray(wishlistData)) setWishlist(wishlistData.map(entry => entry.productId));
    })().catch(error => reportBackgroundFailure("authenticated cart sync", error));
    return () => { cancelled = true; };
  }, [ready, authVersion, userId]);

  const value = useMemo<StoreContextValue>(() => ({
    bagCount: countItems(cart),
    cart,
    wishlist,
    addToBag: (product, quantity = 1) => {
      const key = `${product.id}:${product.variantId || "default"}`;
      const existing = cart.find(item => item.key === key);
      const addedQuantity = Math.min(Math.max(0, quantity), 20 - (existing?.quantity ?? 0));
      if (addedQuantity <= 0) return;
      const nextCart = existing
        ? cart.map(item => item.key === key ? { ...item, quantity: item.quantity + addedQuantity } : item)
        : [...cart, { key, product, quantity: addedQuantity, variantId: product.variantId }];
      setCart(nextCart);
      const accessToken = token();
      if (!accessToken) {
        recordGuestActivity({
          eventType: "ADD_TO_CART",
          product,
          quantity: addedQuantity,
          itemCount: countItems(nextCart),
        });
      } else if (product.variantId && isUuid(product.id) && isUuid(product.variantId)) {
        void fetch(`${API}/cart/items`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
          body: JSON.stringify({ productId: product.id, variantId: product.variantId, quantity: addedQuantity }),
        }).then(response => reportRequestFailure("Add-to-cart request", response))
          .catch(error => reportBackgroundFailure("authenticated cart update", error));
      }
    },
    removeFromBag: key => {
      const item = cart.find(entry => entry.key === key);
      const nextCart = cart.filter(entry => entry.key !== key);
      setCart(nextCart);
      const accessToken = token();
      if (!accessToken && item) {
        recordGuestActivity({
          eventType: "REMOVE_FROM_CART",
          product: item.product,
          quantity: item.quantity,
          itemCount: countItems(nextCart),
        });
      }
      if (accessToken && item?.variantId) {
        void fetch(`${API}/cart`, { headers: { Authorization: `Bearer ${accessToken}` } })
          .then(async response => {
            reportRequestFailure("Cart request", response);
            const data = await response.json() as { items?: ApiCartItem[] };
            const row = data.items?.find(entry =>
              entry.productId === item.product.id && entry.variantId === item.variantId,
            );
            if (!row) return;
            const removeResponse = await fetch(`${API}/cart/items/${row.id}`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${accessToken}` },
            });
            reportRequestFailure("Remove-from-cart request", removeResponse);
          })
          .catch(error => reportBackgroundFailure("authenticated cart removal", error));
      }
    },
    setQuantity: (key, quantity) => {
      const nextQuantity = Math.max(1, Math.min(20, quantity));
      const item = cart.find(entry => entry.key === key);
      if (!item || item.quantity === nextQuantity) return;
      const nextCart = cart.map(entry => entry.key === key ? { ...entry, quantity: nextQuantity } : entry);
      setCart(nextCart);
      const accessToken = token();
      if (!accessToken) {
        recordGuestActivity({
          eventType: "CART_QUANTITY_UPDATED",
          product: item.product,
          quantity: nextQuantity,
          previousQuantity: item.quantity,
          itemCount: countItems(nextCart),
        });
      } else if (item.variantId) {
        void fetch(`${API}/cart`, { headers: { Authorization: `Bearer ${accessToken}` } })
          .then(async response => {
            reportRequestFailure("Cart request", response);
            const data = await response.json() as { items?: ApiCartItem[] };
            const row = data.items?.find(entry =>
              entry.productId === item.product.id && entry.variantId === item.variantId,
            );
            if (!row) return;
            const updateResponse = await fetch(`${API}/cart/items/${row.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
              body: JSON.stringify({ quantity: nextQuantity }),
            });
            reportRequestFailure("Cart quantity update request", updateResponse);
          })
          .catch(error => reportBackgroundFailure("authenticated cart quantity update", error));
      }
    },
    toggleWishlist: id => {
      const exists = wishlist.includes(id);
      setWishlist(current => current.includes(id)
        ? current.filter(item => item !== id)
        : [...current, id]);
      const accessToken = token();
      if (accessToken && isUuid(id)) {
        void fetch(`${API}/wishlist${exists ? `/${id}` : ""}`, {
          method: exists ? "DELETE" : "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
          ...(exists ? {} : { body: JSON.stringify({ productId: id }) }),
        }).then(response => reportRequestFailure("Wishlist request", response))
          .catch(error => reportBackgroundFailure("wishlist update", error));
      }
    },
    clearCart: () => {
      if (!token()) {
        for (const item of cart) {
          recordGuestActivity({
            eventType: "REMOVE_FROM_CART",
            product: item.product,
            quantity: item.quantity,
            itemCount: 0,
          });
        }
      }
      setCart([]);
    },
  }), [cart, wishlist]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used inside StoreProvider");
  return value;
}
