"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { clearAdminSession, setAdminToken } from "@/lib/admin-api";

const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Unable to sign in with administrative access.");
      const result = await response.json() as { accessToken?: string };
      if (!result.accessToken) throw new Error("Unable to sign in with administrative access.");

      const verification = await fetch(`${API}/account/me`, {
        headers: { Authorization: ["Bearer", result.accessToken].join(" ") },
        cache: "no-store",
      });
      if (!verification.ok) throw new Error("Unable to sign in with administrative access.");
      const user = await verification.json() as { role?: string };
      if (user.role !== "ADMIN" && user.role !== "STAFF") {
        throw new Error("Unable to sign in with administrative access.");
      }

      setAdminToken(result.accessToken);
      setPassword("");
      router.replace("/admin");
      router.refresh();
    } catch {
      setPassword("");
      clearAdminSession();
      setMessage("Unable to sign in with administrative access. Check your credentials or contact the account owner.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="grid min-h-screen place-items-center bg-[#F7F5F0] px-5 py-12 text-ink">
    <section className="w-full max-w-md border border-wine-900/10 bg-white p-7">
      <p className="text-[9px] uppercase tracking-[.2em] text-gold-500">Saawariya Studio</p>
      <h1 className="mt-3 font-display text-4xl text-wine-950">Admin sign in</h1>
      <p className="mt-2 text-sm text-ink/55">Use your authorized administrator or staff account.</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <label className="block text-xs text-ink/70">Email address
          <input required type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} className="mt-1 w-full border border-wine-900/15 px-3 py-3 text-sm" />
        </label>
        <label className="block text-xs text-ink/70">Password
          <input required type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} className="mt-1 w-full border border-wine-900/15 px-3 py-3 text-sm" />
        </label>
        <button disabled={busy} className="w-full bg-wine-900 px-5 py-4 text-[10px] font-semibold uppercase tracking-widest text-white disabled:opacity-50">
          {busy ? "Verifying…" : "Sign in securely"}
        </button>
      </form>
      {message && <p role="alert" className="mt-4 text-sm text-red-800">{message}</p>}
    </section>
  </main>;
}
