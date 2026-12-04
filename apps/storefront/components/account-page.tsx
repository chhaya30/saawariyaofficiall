"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { SimplePage } from "@/components/simple-page";

const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");

type AccountUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "CUSTOMER" | "ADMIN" | "STAFF";
  createdAt: string;
};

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

type AddressForm = Omit<SavedAddress, "id">;
type AuthResponse = { accessToken?: string; user?: AccountUser; message?: string | string[] };

const emptyAddress = (isDefault = false): AddressForm => ({
  label: "",
  fullName: "",
  phone: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postalCode: "",
  country: "India",
  isDefault,
});

async function responseMessage(response: Response, fallback: string) {
  const data = await response.json().catch(() => undefined) as { message?: string | string[] } | undefined;
  return Array.isArray(data?.message) ? data.message.join(", ") : data?.message || fallback;
}

function clearCustomerSession() {
  localStorage.removeItem("saawariya_access_token");
  localStorage.removeItem("saawariya_user");
  window.dispatchEvent(new Event("saawariya-auth-changed"));
}

export default function AccountPage() {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [authError, setAuthError] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState(false);
  const [addressForm, setAddressForm] = useState<AddressForm>(emptyAddress());
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressFormOpen, setAddressFormOpen] = useState(false);
  const [addressBusy, setAddressBusy] = useState("");
  const [addressMessage, setAddressMessage] = useState("");
  const [addressError, setAddressError] = useState(false);
  const [sessionMessage, setSessionMessage] = useState("");

  const loadAddresses = useCallback(async (accessToken: string) => {
    setAddressesLoading(true);
    try {
      const response = await fetch(`${API}/account/addresses`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not load saved addresses."));
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error("The address service returned an unexpected response.");
      setAddresses(data as SavedAddress[]);
      return data as SavedAddress[];
    } finally {
      setAddressesLoading(false);
    }
  }, []);

  useEffect(() => {
    const accessToken = localStorage.getItem("saawariya_access_token");
    if (!accessToken) {
      setCheckingSession(false);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`${API}/account/me`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        });
        if (response.status === 401) {
          clearCustomerSession();
          if (!cancelled) setSessionMessage("Your session expired. Please sign in again.");
          return;
        }
        if (!response.ok) throw new Error(await responseMessage(response, "Could not verify your current session."));
        const profile = await response.json() as AccountUser;
        if (cancelled) return;
        setUser(profile);
        setProfileName(profile.name);
        setProfilePhone(profile.phone || "");
        localStorage.setItem("saawariya_user", JSON.stringify(profile));

        if (profile.role === "CUSTOMER") {
          try {
            await loadAddresses(accessToken);
          } catch (error) {
            if (!cancelled) {
              setAddressError(true);
              setAddressMessage(error instanceof Error ? error.message : "Could not load saved addresses.");
            }
          }
        }
      } catch (error) {
        if (!cancelled) {
          setAuthError(true);
          setAuthMessage(error instanceof Error ? error.message : "Unable to verify your current session.");
        }
      } finally {
        if (!cancelled) setCheckingSession(false);
      }
    })();

    return () => { cancelled = true; };
  }, [loadAddresses]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError(false);
    setAuthMessage("");
    try {
      const body = mode === "login"
        ? { email, password }
        : { name: name.trim(), email, phone: phone.trim() || undefined, password };
      const response = await fetch(`${API}/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not authenticate."));
      const data = await response.json() as AuthResponse;
      if (!data.accessToken || !data.user) throw new Error("The authentication service returned an invalid response.");

      localStorage.setItem("saawariya_access_token", data.accessToken);
      localStorage.setItem("saawariya_user", JSON.stringify(data.user));
      window.dispatchEvent(new Event("saawariya-auth-changed"));
      setUser(data.user);
      setProfileName(data.user.name);
      setProfilePhone(data.user.phone || "");
      setPassword("");
      setSessionMessage("");

      if (data.user.role === "CUSTOMER") {
        try {
          await loadAddresses(data.accessToken);
        } catch (error) {
          setAddressError(true);
          setAddressMessage(error instanceof Error ? error.message : "Could not load saved addresses.");
        }
      }
    } catch (error) {
      setAuthError(true);
      setAuthMessage(error instanceof Error ? error.message : "Unable to connect to the account service.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const accessToken = localStorage.getItem("saawariya_access_token");
    if (!accessToken) {
      setProfileError(true);
      setProfileMessage("Sign in again to update your profile.");
      return;
    }
    setProfileBusy(true);
    setProfileError(false);
    setProfileMessage("");
    try {
      const response = await fetch(`${API}/account/me`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ name: profileName.trim(), phone: profilePhone.trim() || null }),
      });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not update your profile."));
      const updated = await response.json() as AccountUser;
      setUser(updated);
      setProfileName(updated.name);
      setProfilePhone(updated.phone || "");
      localStorage.setItem("saawariya_user", JSON.stringify(updated));
      setProfileMessage("Your profile has been updated.");
    } catch (error) {
      setProfileError(true);
      setProfileMessage(error instanceof Error ? error.message : "Could not update your profile.");
    } finally {
      setProfileBusy(false);
    }
  }

  async function submitAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const accessToken = localStorage.getItem("saawariya_access_token");
    if (!accessToken) {
      setAddressError(true);
      setAddressMessage("Sign in again to manage saved addresses.");
      return;
    }
    setAddressBusy("save");
    setAddressError(false);
    setAddressMessage("");
    try {
      const endpoint = editingAddressId
        ? `${API}/account/addresses/${editingAddressId}`
        : `${API}/account/addresses`;
      const response = await fetch(endpoint, {
        method: editingAddressId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          ...addressForm,
          label: addressForm.label?.trim() || null,
          line2: addressForm.line2?.trim() || null,
          country: addressForm.country.trim() || "India",
        }),
      });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not save this address."));
      await loadAddresses(accessToken);
      setAddressForm(emptyAddress());
      setEditingAddressId(null);
      setAddressFormOpen(false);
      setAddressMessage(editingAddressId ? "Address updated." : "Address saved.");
    } catch (error) {
      setAddressError(true);
      setAddressMessage(error instanceof Error ? error.message : "Could not save this address.");
    } finally {
      setAddressBusy("");
    }
  }

  async function setDefaultAddress(address: SavedAddress) {
    const accessToken = localStorage.getItem("saawariya_access_token");
    if (!accessToken) return;
    setAddressBusy(address.id);
    setAddressError(false);
    setAddressMessage("");
    try {
      const response = await fetch(`${API}/account/addresses/${address.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ isDefault: true }),
      });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not set the default address."));
      await loadAddresses(accessToken);
      setAddressMessage("Default address updated.");
    } catch (error) {
      setAddressError(true);
      setAddressMessage(error instanceof Error ? error.message : "Could not set the default address.");
    } finally {
      setAddressBusy("");
    }
  }

  async function deleteAddress(address: SavedAddress) {
    if (!window.confirm("Delete this saved address?")) return;
    const accessToken = localStorage.getItem("saawariya_access_token");
    if (!accessToken) return;
    setAddressBusy(address.id);
    setAddressError(false);
    setAddressMessage("");
    try {
      const response = await fetch(`${API}/account/addresses/${address.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) throw new Error(await responseMessage(response, "Could not delete the address."));
      await loadAddresses(accessToken);
      setAddressMessage("Address deleted.");
    } catch (error) {
      setAddressError(true);
      setAddressMessage(error instanceof Error ? error.message : "Could not delete the address.");
    } finally {
      setAddressBusy("");
    }
  }

  function editAddress(address: SavedAddress) {
    const { id, ...form } = address;
    setEditingAddressId(id);
    setAddressForm(form);
    setAddressFormOpen(true);
    setAddressMessage("");
  }

  function signOut() {
    clearCustomerSession();
    setUser(null);
    setAddresses([]);
    setAddressFormOpen(false);
    setPassword("");
    setMode("login");
    setAuthMessage("You have signed out.");
    setAuthError(false);
    setSessionMessage("");
  }

  const isCustomer = user?.role === "CUSTOMER";

  if (checkingSession) {
    return <SimplePage eyebrow="Your Saawariya space" title="Account access." description="Verifying your account session.">
      <p className="mt-8 text-sm" role="status">Please wait while we check your session…</p>
    </SimplePage>;
  }

  if (!user) {
    return <SimplePage eyebrow="Welcome back" title="Your Saawariya space." description="Sign in to manage your profile, saved addresses, wishlist and orders.">
      <div className="mt-8 max-w-md border border-wine-900/10 bg-white/50 p-6">
        <div className="mb-5 flex gap-5 text-[10px] font-semibold uppercase tracking-widest">
          <button type="button" aria-pressed={mode === "login"} onClick={() => { setMode("login"); setAuthMessage(""); setAuthError(false); }} className={mode === "login" ? "border-b border-wine-900 pb-2 text-wine-900" : "text-ink/55"}>Sign in</button>
          <button type="button" aria-pressed={mode === "register"} onClick={() => { setMode("register"); setAuthMessage(""); setAuthError(false); }} className={mode === "register" ? "border-b border-wine-900 pb-2 text-wine-900" : "text-ink/55"}>Create account</button>
        </div>
        <form onSubmit={submitAuth} className="space-y-3">
          {mode === "register" && <>
            <label className="block text-xs text-ink/70">Full name
              <input required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={event => setName(event.target.value)} className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/>
            </label>
            <label className="block text-xs text-ink/70">Phone <span className="text-ink/45">(optional)</span>
              <input type="tel" maxLength={24} autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/>
            </label>
          </>}
          <label className="block text-xs text-ink/70">Email address
            <input required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/>
          </label>
          <div className="block text-xs text-ink/70">
            <label htmlFor="account-password">Password</label>
            <span className="mt-1 flex border border-wine-900/15">
              <input id="account-password" required minLength={8} type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={event => setPassword(event.target.value)} className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm"/>
              <button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"} className="px-3 text-xs text-wine-900 underline underline-offset-4">{showPassword ? "Hide" : "Show"}</button>
            </span>
            {mode === "register" && <span className="mt-1 block text-[11px] text-ink/50">Use at least 8 characters.</span>}
          </div>
          <button disabled={authBusy} className="mt-2 w-full bg-wine-900 px-5 py-4 text-[10px] font-semibold uppercase tracking-widest text-white disabled:opacity-50">
            {authBusy ? "Please wait…" : mode === "login" ? "Sign in securely" : "Create account"}
          </button>
        </form>
        {(sessionMessage || authMessage) && <p role={authError ? "alert" : "status"} className={`mt-4 text-sm ${authError ? "text-red-800" : "text-wine-900"}`}>{sessionMessage || authMessage}</p>}
        <p className="mt-4 text-xs leading-5 text-ink/55">Account creation does not grant staff privileges. The storefront does not save your password in browser storage.</p>
      </div>
    </SimplePage>;
  }

  if (!isCustomer) {
    return <SimplePage eyebrow="Saawariya Studio" title="Staff account detected." description="Customer account tools are separate from staff access.">
      <div className="mt-8 border border-wine-900/10 bg-white/50 p-6">
        <p className="text-sm text-ink/70">Use the staff workspace for administrative tasks.</p>
        <div className="mt-5 flex flex-wrap gap-5 text-sm">
          <Link href="/admin" className="text-wine-900 underline underline-offset-4">Open staff workspace</Link>
          <button type="button" onClick={signOut} className="text-wine-900 underline underline-offset-4">Sign out</button>
        </div>
      </div>
    </SimplePage>;
  }

  return <SimplePage eyebrow="My account" title={`Welcome, ${user.name}.`} description="Manage your personal details, delivery addresses and saved Saawariya pieces.">
    <div className="mt-8 grid gap-8 md:grid-cols-[190px_minmax(0,1fr)]">
      <nav aria-label="Account navigation" className="flex flex-wrap gap-2 border-b border-wine-900/10 pb-4 md:block md:border-b-0 md:border-r md:pb-0 md:pr-5">
        <a href="#overview" className="rounded-full border border-wine-900/10 px-3 py-2 text-[10px] uppercase tracking-wider hover:border-wine-900/40 md:mb-2 md:block md:rounded-none md:border-0 md:px-0">Overview</a>
        <a href="#profile" className="rounded-full border border-wine-900/10 px-3 py-2 text-[10px] uppercase tracking-wider hover:border-wine-900/40 md:mb-2 md:block md:rounded-none md:border-0 md:px-0">Profile</a>
        <a href="#addresses" className="rounded-full border border-wine-900/10 px-3 py-2 text-[10px] uppercase tracking-wider hover:border-wine-900/40 md:mb-2 md:block md:rounded-none md:border-0 md:px-0">Addresses</a>
        <Link href="/wishlist" className="rounded-full border border-wine-900/10 px-3 py-2 text-[10px] uppercase tracking-wider hover:border-wine-900/40 md:mb-2 md:block md:rounded-none md:border-0 md:px-0">Wishlist</Link>
        <Link href="/orders" className="rounded-full border border-wine-900/10 px-3 py-2 text-[10px] uppercase tracking-wider hover:border-wine-900/40 md:mb-2 md:block md:rounded-none md:border-0 md:px-0">My orders</Link>
        <a href="#settings" className="rounded-full border border-wine-900/10 px-3 py-2 text-[10px] uppercase tracking-wider hover:border-wine-900/40 md:mb-2 md:block md:rounded-none md:border-0 md:px-0">Settings</a>
      </nav>

      <div className="min-w-0 space-y-10">
        <section id="overview" className="scroll-mt-8">
          <h2 className="font-display text-3xl text-wine-900">Account overview</h2>
          <p className="mt-2 text-sm text-ink/60">Signed in as {user.email}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Link href="/orders" className="border border-wine-900/10 p-4 transition hover:border-wine-900/35">
              <span className="block text-[9px] uppercase tracking-widest text-gold-500">Orders</span>
              <span className="mt-2 block font-display text-xl text-wine-900">View order history</span>
            </Link>
            <Link href="/wishlist" className="border border-wine-900/10 p-4 transition hover:border-wine-900/35">
              <span className="block text-[9px] uppercase tracking-widest text-gold-500">Saved pieces</span>
              <span className="mt-2 block font-display text-xl text-wine-900">Open wishlist</span>
            </Link>
            <a href="#addresses" className="border border-wine-900/10 p-4 transition hover:border-wine-900/35">
              <span className="block text-[9px] uppercase tracking-widest text-gold-500">Delivery</span>
              <span className="mt-2 block font-display text-xl text-wine-900">{addresses.length} saved {addresses.length === 1 ? "address" : "addresses"}</span>
            </a>
          </div>
        </section>

        <section id="profile" className="scroll-mt-8 border-t border-wine-900/10 pt-8">
          <h2 className="font-display text-3xl text-wine-900">Your profile</h2>
          <p className="mt-2 text-sm text-ink/55">Update the name and contact phone associated with this account. Email is used as the sign-in identity.</p>
          <form onSubmit={submitProfile} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-xs text-ink/70">Full name
              <input required minLength={2} maxLength={80} value={profileName} onChange={event => setProfileName(event.target.value)} className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/>
            </label>
            <label className="text-xs text-ink/70">Phone <span className="text-ink/45">(optional)</span>
              <input type="tel" maxLength={24} value={profilePhone} onChange={event => setProfilePhone(event.target.value)} className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/>
            </label>
            <label className="text-xs text-ink/70 sm:col-span-2">Email address
              <input type="email" readOnly value={user.email} className="mt-1 w-full border border-wine-900/10 bg-ivory-100 px-3 py-3 text-sm text-ink/60"/>
            </label>
            <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
              <button disabled={profileBusy} className="bg-wine-900 px-5 py-3 text-[10px] font-semibold uppercase tracking-widest text-white disabled:opacity-50">{profileBusy ? "Saving…" : "Save profile"}</button>
              {profileMessage && <p role={profileError ? "alert" : "status"} className={`text-xs ${profileError ? "text-red-800" : "text-wine-900"}`}>{profileMessage}</p>}
            </div>
          </form>
        </section>

        <section id="addresses" className="scroll-mt-8 border-t border-wine-900/10 pt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-3xl text-wine-900">Saved addresses</h2>
              <p className="mt-2 text-sm text-ink/55">Your addresses are private to your account and can be selected at checkout.</p>
            </div>
            {!addressFormOpen && <button type="button" onClick={() => { setEditingAddressId(null); setAddressForm(emptyAddress(addresses.length === 0)); setAddressFormOpen(true); setAddressMessage(""); setAddressError(false); }} className="border border-wine-900/25 px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-wine-900">Add address</button>}
          </div>

          {addressMessage && <p role={addressError ? "alert" : "status"} className={`mt-4 text-sm ${addressError ? "text-red-800" : "text-wine-900"}`}>{addressMessage}</p>}
          {addressesLoading && <p role="status" className="mt-5 text-sm text-ink/55">Loading saved addresses…</p>}
          {addresses.length === 0 && !addressesLoading && !addressFormOpen && <p className="mt-5 border border-dashed border-wine-900/20 p-5 text-sm text-ink/55">No saved addresses yet. Add one to make checkout easier.</p>}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {addresses.map(address => <article key={address.id} className="border border-wine-900/10 bg-white/40 p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold text-wine-900">{address.label || "Delivery address"}</h3>
                {address.isDefault && <span className="shrink-0 bg-ivory-100 px-2 py-1 text-[9px] uppercase tracking-widest text-wine-900">Default</span>}
              </div>
              <p className="mt-3 text-sm leading-6 text-ink/75">{address.fullName}<br/>{address.phone}<br/>{address.line1}{address.line2 ? `, ${address.line2}` : ""}<br/>{address.city}, {address.state} {address.postalCode}<br/>{address.country}</p>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs">
                <button type="button" onClick={() => editAddress(address)} className="text-wine-900 underline underline-offset-4">Edit</button>
                {!address.isDefault && <button type="button" disabled={addressBusy === address.id} onClick={() => void setDefaultAddress(address)} className="text-wine-900 underline underline-offset-4 disabled:opacity-50">{addressBusy === address.id ? "Updating…" : "Set as default"}</button>}
                <button type="button" disabled={addressBusy === address.id} onClick={() => void deleteAddress(address)} className="text-red-800 underline underline-offset-4 disabled:opacity-50">Delete</button>
              </div>
            </article>)}
          </div>

          {addressFormOpen && <form onSubmit={submitAddress} className="mt-6 border border-wine-900/15 bg-white/50 p-5">
            <h3 className="font-display text-2xl text-wine-900">{editingAddressId ? "Edit address" : "Add a delivery address"}</h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-ink/70">Label <span className="text-ink/45">(optional)</span><input maxLength={40} value={addressForm.label || ""} onChange={event => setAddressForm(current => ({ ...current, label: event.target.value }))} placeholder="Home, work…" className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/></label>
              <label className="text-xs text-ink/70">Full name<input required maxLength={80} value={addressForm.fullName} onChange={event => setAddressForm(current => ({ ...current, fullName: event.target.value }))} autoComplete="name" className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/></label>
              <label className="text-xs text-ink/70">Phone<input required type="tel" maxLength={24} value={addressForm.phone} onChange={event => setAddressForm(current => ({ ...current, phone: event.target.value }))} autoComplete="tel" className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/></label>
              <label className="text-xs text-ink/70 sm:col-span-2">Address line 1<input required maxLength={180} value={addressForm.line1} onChange={event => setAddressForm(current => ({ ...current, line1: event.target.value }))} autoComplete="address-line1" className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/></label>
              <label className="text-xs text-ink/70 sm:col-span-2">Address line 2 <span className="text-ink/45">(optional)</span><input maxLength={180} value={addressForm.line2 || ""} onChange={event => setAddressForm(current => ({ ...current, line2: event.target.value }))} autoComplete="address-line2" className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/></label>
              <label className="text-xs text-ink/70">City<input required maxLength={80} value={addressForm.city} onChange={event => setAddressForm(current => ({ ...current, city: event.target.value }))} autoComplete="address-level2" className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/></label>
              <label className="text-xs text-ink/70">State<input required maxLength={80} value={addressForm.state} onChange={event => setAddressForm(current => ({ ...current, state: event.target.value }))} autoComplete="address-level1" className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/></label>
              <label className="text-xs text-ink/70">Postal code<input required maxLength={16} value={addressForm.postalCode} onChange={event => setAddressForm(current => ({ ...current, postalCode: event.target.value }))} autoComplete="postal-code" className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/></label>
              <label className="text-xs text-ink/70">Country<input maxLength={80} value={addressForm.country} onChange={event => setAddressForm(current => ({ ...current, country: event.target.value }))} autoComplete="country-name" className="mt-1 w-full border border-wine-900/15 bg-transparent px-3 py-3 text-sm"/></label>
            </div>
            <label className="mt-4 flex items-center gap-2 text-xs text-ink/70"><input type="checkbox" checked={addressForm.isDefault} onChange={event => setAddressForm(current => ({ ...current, isDefault: event.target.checked }))}/> Set as default address</label>
            <div className="mt-5 flex flex-wrap gap-3">
              <button disabled={addressBusy === "save"} className="bg-wine-900 px-5 py-3 text-[10px] font-semibold uppercase tracking-widest text-white disabled:opacity-50">{addressBusy === "save" ? "Saving…" : editingAddressId ? "Save changes" : "Save address"}</button>
              <button type="button" onClick={() => { setAddressFormOpen(false); setEditingAddressId(null); setAddressForm(emptyAddress()); }} className="border border-wine-900/20 px-5 py-3 text-[10px] font-semibold uppercase tracking-widest text-wine-900">Cancel</button>
            </div>
          </form>}
        </section>

        <section id="settings" className="scroll-mt-8 border-t border-wine-900/10 pt-8">
          <h2 className="font-display text-3xl text-wine-900">Account settings</h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-xs uppercase tracking-widest text-ink/45">Email</dt><dd className="mt-1 break-words text-ink/75">{user.email}</dd></div>
            <div><dt className="text-xs uppercase tracking-widest text-ink/45">Member since</dt><dd className="mt-1 text-ink/75">{new Date(user.createdAt).toLocaleDateString("en-IN")}</dd></div>
          </dl>
          <p className="mt-4 text-xs leading-5 text-ink/55">Password changes are not supported by the current account service. Contact the account owner if you need help accessing your account.</p>
          <button type="button" onClick={signOut} className="mt-5 border border-wine-900/25 px-5 py-3 text-[10px] font-semibold uppercase tracking-widest text-wine-900">Sign out</button>
        </section>
      </div>
    </div>
  </SimplePage>;
}
