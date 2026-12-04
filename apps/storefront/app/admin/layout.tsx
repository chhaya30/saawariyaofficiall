"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ADMIN_SESSION_INVALID_EVENT, adminFetch, clearAdminSession, getAdminToken } from "@/lib/admin-api";

type AccessState = "checking" | "authorized" | "error";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<AccessState>("checking");
  const [retry, setRetry] = useState(0);

  const verify = useCallback(async () => {
    if (pathname === "/admin/login") {
      setState("authorized");
      return;
    }

    if (!getAdminToken()) {
      router.replace("/admin/login");
      return;
    }

    setState("checking");
    try {
      const user = await adminFetch<{ role?: string }>("/account/me");
      if (user.role !== "ADMIN" && user.role !== "STAFF") {
        clearAdminSession();
        router.replace("/admin/login");
        return;
      }
      setState("authorized");
    } catch (error) {
      if (error instanceof Error && "status" in error && [401, 403].includes(Number(error.status))) {
        clearAdminSession();
        router.replace("/admin/login");
      } else {
        setState("error");
      }
    }
  }, [pathname, router]);

  useEffect(() => { void verify(); }, [retry, verify]);

  useEffect(() => {
    const handleInvalidSession = () => {
      clearAdminSession();
      router.replace("/admin/login");
    };
    window.addEventListener(ADMIN_SESSION_INVALID_EVENT, handleInvalidSession);
    return () => window.removeEventListener(ADMIN_SESSION_INVALID_EVENT, handleInvalidSession);
  }, [router]);

  function logout() {
    clearAdminSession();
    router.replace("/admin/login");
  }

  if (pathname === "/admin/login") return children;
  if (state !== "authorized") {
    return <main className="grid min-h-screen place-items-center bg-[#F7F5F0] p-6 text-center">
      <div>
        <p role={state === "error" ? "alert" : "status"} className="text-sm text-wine-900">
          {state === "error" ? "Could not verify the admin session. Check the API connection and retry." : "Verifying admin access…"}
        </p>
        {state === "error" && <button onClick={() => setRetry(value => value + 1)} className="mt-4 border border-wine-900/20 px-4 py-2 text-xs">Retry</button>}
      </div>
    </main>;
  }

  return <>
    <div className="flex items-center justify-between border-b border-wine-900/10 bg-white px-5 py-2 text-xs">
      <span className="text-ink/60">Authorized admin session</span>
      <button onClick={logout} className="text-wine-900 underline">Sign out</button>
    </div>
    {children}
  </>;
}
