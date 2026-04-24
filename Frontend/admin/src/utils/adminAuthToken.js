import { clearAdminSecuritySessionAccess } from "./adminSecurityAccessSession";

const INVALID_TOKEN_VALUES = new Set(["", "null", "undefined"]);

const normalizeToken = (value) => {
  const token = String(value || "").trim();
  if (INVALID_TOKEN_VALUES.has(token.toLowerCase())) {
    return "";
  }
  return token;
};

const decodeBase64Url = (value) => {
  const normalized = String(value || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  return atob(padded);
};

export const getStoredAdminToken = () => {
  if (typeof window === "undefined") return "";
  try {
    return normalizeToken(localStorage.getItem("adminToken"));
  } catch (_) {
    return "";
  }
};

export const clearAdminSession = () => {
  if (typeof window === "undefined") return;
  try {
    localStorage.clear();
    sessionStorage.clear();
    clearAdminSecuritySessionAccess();
  } catch (_) {
    // no-op
  }
};

export const isAdminTokenValid = (token) => {
  const safeToken = normalizeToken(token);
  if (!safeToken) return false;

  const parts = safeToken.split(".");
  if (parts.length !== 3) return false;

  try {
    // Validate JWT payload is parseable; backend remains source of truth
    // for expiration, revocation, and password-change invalidation checks.
    const payload = JSON.parse(decodeBase64Url(parts[1]));
    return typeof payload === "object" && payload !== null;
  } catch (_) {
    return false;
  }
};
