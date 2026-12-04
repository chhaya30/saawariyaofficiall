const API = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1").replace(/\/$/, "");

export const ADMIN_TOKEN_KEY = "saawariya_staff_token";
export const ADMIN_SESSION_INVALID_EVENT = "saawariya:admin-session-invalid";

export class AdminApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "AdminApiError";
  }
}

export function getAdminToken() {
  return typeof window === "undefined" ? "" : window.sessionStorage.getItem(ADMIN_TOKEN_KEY) || "";
}

export function setAdminToken(token: string) {
  if (typeof window !== "undefined") window.sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
}

export function clearAdminSession() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
}

export async function adminFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAdminToken();
  if (!token) {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(ADMIN_SESSION_INVALID_EVENT, { detail: { status: 401 } }));
    }
    throw new AdminApiError("Your admin session has ended. Please sign in again.", 401);
  }

  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  headers.set("Authorization", ["Bearer", token].join(" "));
  const response = await fetch(`${API}${path}`, { ...init, headers, cache: "no-store" });

  if (response.status === 401 || response.status === 403) {
    clearAdminSession();
    window.dispatchEvent(new CustomEvent(ADMIN_SESSION_INVALID_EVENT, { detail: { status: response.status } }));
  }

  const data = response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (!response.ok) {
    const message = response.status === 401
      ? "Your admin session has expired. Please sign in again."
      : response.status === 403
        ? "Your account no longer has permission to perform this action."
        : Array.isArray(data?.message)
          ? data.message.join(", ")
          : data?.message || `Admin request failed (${response.status})`;
    throw new AdminApiError(message, response.status);
  }
  return data as T;
}

export function uploadAdminFile<T = unknown>(
  path: string,
  file: File,
  onProgress: (progress: number) => void,
): Promise<T> {
  const token = getAdminToken();
  if (!token) {
    window.dispatchEvent(new CustomEvent(ADMIN_SESSION_INVALID_EVENT, { detail: { status: 401 } }));
    return Promise.reject(new AdminApiError("Your admin session has ended. Please sign in again.", 401));
  }

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const body = new FormData();
    body.append("file", file);
    request.open("POST", `${API}${path}`);
    request.setRequestHeader("Authorization", `Bearer ${token}`);
    request.responseType = "text";
    request.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new AdminApiError("Could not reach the API while uploading the image.", 0));
    request.onload = () => {
      let data: { message?: string | string[] } | undefined;
      try {
        data = request.responseText ? JSON.parse(request.responseText) as { message?: string | string[] } : undefined;
      } catch {
        data = undefined;
      }

      if (request.status === 401 || request.status === 403) {
        clearAdminSession();
        window.dispatchEvent(new CustomEvent(ADMIN_SESSION_INVALID_EVENT, { detail: { status: request.status } }));
      }
      if (request.status < 200 || request.status >= 300) {
        const message = Array.isArray(data?.message)
          ? data.message.join(", ")
          : data?.message || `Image upload failed (${request.status})`;
        reject(new AdminApiError(message, request.status));
        return;
      }
      try {
        resolve(request.responseText ? JSON.parse(request.responseText) as T : undefined as T);
      } catch {
        reject(new AdminApiError("The API returned an invalid image upload response.", request.status));
      }
    };
    request.send(body);
  });
}
