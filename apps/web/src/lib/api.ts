const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";
const CACHEABLE_GET_PATHS = new Set(["/academic/structure", "/metadata/all"]);
const responseCache = new Map<string, { expiresAt: number; payload: unknown }>();

interface ApiRequestOptions extends RequestInit {
  skipAuth?: boolean;
}

export async function apiFetch<T>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<{ success: boolean; message: string; data: T }> {
  const method = (options.method || "GET").toUpperCase();
  const isCacheableGet = method === "GET" && CACHEABLE_GET_PATHS.has(endpoint);
  if (isCacheableGet) {
    const cached = responseCache.get(endpoint);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.payload as { success: boolean; message: string; data: T };
    }
  }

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
      }
    }
  }

  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.message || "Request failed");
  }
  if (isCacheableGet) {
    responseCache.set(endpoint, { expiresAt: Date.now() + 60_000, payload: json });
  }
  return json;
}
