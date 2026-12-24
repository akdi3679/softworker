const API = "/api/ops";

let refreshPromise: Promise<boolean> | null = null;

function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]*)/);
  return m ? decodeURIComponent(m[1]) : null;
}

async function refreshAccessToken(): Promise<boolean> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      console.log("ðŸ”„ [api] refresh...");
      const res = await fetch(`${API}/auth/refresh`, { method: "POST" });
      console.log("ðŸ”„ [api] refresh status:", res.status);
      return res.ok;
    } catch (e) {
      console.error("ðŸ”„ [api] refresh error:", e);
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

async function apiFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers);
  if (["POST", "PUT", "DELETE", "PATCH"].includes(method)) {
    const csrf = getCsrfToken();
    if (csrf) headers.set("X-CSRF-Token", csrf);
  }

  let res = await fetch(`${API}${path}`, { ...options, headers });
  console.log(`ðŸ“¡ [api] ${method} ${path} -> ${res.status}`);

  if (res.status === 401 && !path.startsWith("/auth/")) {
    const ok = await refreshAccessToken();
    if (ok) {
      const retryHeaders = new Headers(options.headers);
      if (["POST", "PUT", "DELETE", "PATCH"].includes(method)) {
        const csrf = getCsrfToken();
        if (csrf) retryHeaders.set("X-CSRF-Token", csrf);
      }
      res = await fetch(`${API}${path}`, { ...options, headers: retryHeaders });
      console.log(`ðŸ” [api] retry ${method} ${path} -> ${res.status}`);
    } else if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
  }
  return res;
}

export async function login(email: string, password: string) {
  return apiFetch("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

export async function logout() {
  try {
    await apiFetch("/auth/logout", { method: "POST" });
  } finally {
    if (typeof window !== "undefined") window.location.replace("/login");
  }
}

export async function fetchSignups() {
  const r = await apiFetch("/signups");
  if (!r.ok) throw new Error("Failed to fetch signups");
  return r.json();
}

export async function fetchPendingRecoveries() {
  const r = await apiFetch("/recovery/pending");
  if (!r.ok) throw new Error("Failed to fetch recoveries");
  return r.json();
}

export async function approveRecovery(id: string) {
  const r = await apiFetch(`/recovery/${id}/approve`, { method: "POST" });
  if (!r.ok) throw new Error("Failed to approve recovery");
  return r.json();
}