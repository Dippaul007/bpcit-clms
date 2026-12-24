const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";

const responseCache = new Map<string, { expiresAt: number; payload: unknown }>();
const inFlightGets = new Map<string, Promise<{ success: boolean; message: string; data: unknown }>>();

function getCacheTtlMs(endpoint: string): number {
  const path = endpoint.split("?")[0];
  if (path === "/academic/structure" || path === "/metadata/all") return 5 * 60_000;
  if (path.startsWith("/settings")) return 2 * 60_000;
  if (path.startsWith("/announcements")) return 60_000;
  if (
    path.startsWith("/dashboard") ||
    path.startsWith("/books") ||
    path.startsWith("/notifications") ||
    path.startsWith("/reservations") ||
    path.startsWith("/circulation")
  ) {
    return 15_000;
  }
  return 0;
}

export function clearApiCache(prefix?: string): void {
  if (!prefix) {
    responseCache.clear();
    return;
  }
  for (const key of Array.from(responseCache.keys())) {
    if (key.startsWith(prefix)) {
      responseCache.delete(key);
    }
  }
}

interface ApiRequestOptions extends RequestInit {
  skipAuth?: boolean;
  skipCache?: boolean;
}

export async function apiFetch<T>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<{ success: boolean; message: string; data: T }> {
  const method = (options.method || "GET").toUpperCase();
  const isGet = method === "GET";
  const ttlMs = isGet && !options.skipCache ? getCacheTtlMs(endpoint) : 0;

  if (ttlMs > 0) {
    const cached = responseCache.get(endpoint);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.payload as { success: boolean; message: string; data: T };
    }
  }

  // Deduplicate simultaneous identical GET requests
  if (isGet && !options.skipCache) {
    const existing = inFlightGets.get(endpoint);
    if (existing) {
      return existing as Promise<{ success: boolean; message: string; data: T }>;
    }
  }

  const runRequest = async (): Promise<{ success: boolean; message: string; data: T }> => {
    const headers = new Headers(options.headers);
    if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }

    if (!options.skipAuth && typeof window !== "undefined") {
      const accessToken = sessionStorage.getItem("bpcit_access_token");
      if (accessToken) {
        headers.set("Authorization", `Bearer ${accessToken}`);
      }
    }

    let res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });

    // Auto-refresh token once on 401
    if (res.status === 401 && !options.skipAuth && typeof window !== "undefined") {
      const refreshToken = sessionStorage.getItem("bpcit_refresh_token");
      if (refreshToken) {
        const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });

        if (refreshRes.ok) {
          const refreshJson = await refreshRes.json();
          sessionStorage.setItem("bpcit_access_token", refreshJson.data.accessToken);
          sessionStorage.setItem("bpcit_refresh_token", refreshJson.data.refreshToken);
          headers.set("Authorization", `Bearer ${refreshJson.data.accessToken}`);
          res = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
        } else {
          sessionStorage.removeItem("bpcit_access_token");
          sessionStorage.removeItem("bpcit_refresh_token");
          sessionStorage.removeItem("bpcit_user_cache");
          clearApiCache();
        }
      }
    }

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || "Request failed");
    }

    if (ttlMs > 0) {
      responseCache.set(endpoint, { expiresAt: Date.now() + ttlMs, payload: json });
    } else if (!isGet) {
      // Any write mutation clears cached reads so data stays immediately accurate
      clearApiCache();
    }

    return json;
  };

  if (isGet && !options.skipCache) {
    const promise = runRequest().finally(() => {
      inFlightGets.delete(endpoint);
    });
    inFlightGets.set(endpoint, promise as Promise<{ success: boolean; message: string; data: unknown }>);
    return promise;
  }

  return runRequest();
}
