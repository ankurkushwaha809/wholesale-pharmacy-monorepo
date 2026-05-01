import { API_BASE_CANDIDATES } from "../config";

const getToken = () =>
  typeof window !== "undefined" ? localStorage.getItem("token") : null;

function buildAuthHeader() {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function forceLogoutIfBlocked(status, data) {
  if (typeof window === "undefined") return;
  const hasToken = !!localStorage.getItem("token");
  if (!hasToken) return;

  const message = String(data?.message || "").toLowerCase();
  const isBlocked = status === 403 && message.includes("blocked");
  const isUnauthorized = status === 401;

  if (!isBlocked && !isUnauthorized) return;

  if (isBlocked && data?.message) {
    try {
      sessionStorage.setItem("blocked_message", String(data.message));
    } catch (_) {}
  }

  localStorage.removeItem("token");
  localStorage.removeItem("user");

  const protectedPaths = [
    "/profile",
    "/ordered-products",
    "/wallet",
    "/kyc",
    "/checkout",
    "/notifications",
    "/wishlist",
    "/addresses",
  ];

  const isCurrentPathProtected = protectedPaths.some((p) =>
    window.location.pathname.startsWith(p),
  );

  if (isCurrentPathProtected && window.location.pathname !== "/login") {
    window.location.href = isBlocked ? "/login?blocked=1" : "/login";
  }
}

function isNetworkFailure(error) {
  const message = String(error?.message || "").toLowerCase();
  const name = String(error?.name || "").toLowerCase();
  return (
    message.includes("network request failed") ||
    message.includes("failed to fetch") ||
    message.includes("fetch failed") ||
    message.includes("networkerror") ||
    message.includes("aborted") ||
    name === "aborterror" ||
    name === "timeout"
  );
}

function isHtmlResponse(raw, contentType = "") {
  const type = String(contentType || "").toLowerCase();
  const body = String(raw || "")
    .trim()
    .toLowerCase();
  return (
    type.includes("text/html") ||
    body.startsWith("<!doctype html") ||
    body.startsWith("<html")
  );
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function fetchWithFallback(path, init = {}) {
  const bases = Array.isArray(API_BASE_CANDIDATES) ? API_BASE_CANDIDATES : [];
  let lastError = null;
  const MAX_RETRIES_PER_HOST = 3; 
  const TIMEOUT_MS = 20000;

  for (const base of bases) {
    for (let attempt = 0; attempt <= MAX_RETRIES_PER_HOST; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

      try {
        const fullUrl = `${base.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
        const res = await fetch(fullUrl, {
          ...init,
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        const contentType = String(res.headers.get("content-type") || "");

        // If server returns 5xx, try to read the body and then retry.
        if (res.status >= 500) {
           let errorDetail = "";
           try {
             const data = await res.json();
             errorDetail = data.message || JSON.stringify(data);
           } catch {
             try { errorDetail = await res.text(); } catch {}
           }
           throw new Error(`Server Error (${res.status}): ${errorDetail || 'Unknown error'}`);
        }

        // If a candidate returns website HTML for an API call, try the next base.
        if (contentType.toLowerCase().includes("text/html")) {
          const sample = await res.clone().text();
          if (isHtmlResponse(sample, contentType)) {
            lastError = new Error(`Non-API HTML response from ${base}`);
            break; // Move to next host
          }
        }

        return res;
      } catch (error) {
        clearTimeout(timeoutId);
        lastError = error;
        
        console.warn(`[API] Attempt ${attempt + 1} failed for ${path} on ${base}:`, error.message);
        
        if (!isNetworkFailure(error) && !error.message.includes("Server Error")) {
          throw error;
        }
        if (attempt < MAX_RETRIES_PER_HOST) {
          const delay = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
          await wait(delay);
          continue;
        }
      }
    }
  }

  if (lastError) {
    const error = new Error(
      `Network request failed after trying ${bases.length} API host(s). ${lastError.message}`,
    );
    error.cause = lastError;
    throw error;
  }

  throw new Error("No API base URL configured");
}

export async function parseResponse(res) {
  const raw = await res.text();
  let data = null;
  const contentType = String(res.headers.get("content-type") || "");

  if (isHtmlResponse(raw, contentType)) {
    const error = new Error("Received HTML instead of JSON from API endpoint.");
    error.status = res.status;
    error.data = null;
    throw error;
  }

  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = { message: raw };
    }
  }

  if (!res.ok) {
    forceLogoutIfBlocked(res.status, data);
    const error = new Error(
      data?.message || `Request failed with status ${res.status}`,
    );
    error.status = res.status;
    error.data = data;
    throw error;
  }

  return data;
}

export async function apiGet(path) {
  const res = await fetchWithFallback(path, {
    headers: {
      ...buildAuthHeader(),
    },
  });
  return parseResponse(res);
}

export async function apiPost(path, body) {
  const res = await fetchWithFallback(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...buildAuthHeader(),
    },
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

export async function apiPut(path, body) {
  const res = await fetchWithFallback(path, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...buildAuthHeader(),
    },
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

export async function apiDelete(path) {
  const res = await fetchWithFallback(path, {
    method: "DELETE",
    headers: {
      ...buildAuthHeader(),
    },
  });
  return parseResponse(res);
}
