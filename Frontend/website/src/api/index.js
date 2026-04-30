import { API_BASE_CANDIDATES } from "../config";
import {
  apiGet,
  apiPost,
  apiPut,
  apiDelete,
  fetchWithFallback,
  parseResponse,
} from "./client";

export const getProducts = (params = {}) => {
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v != null && v !== ""),
  );
  const q = new URLSearchParams(clean).toString();
  return apiGet(`/products${q ? `?${q}` : ""}`);
};

export const getProductById = (id) => apiGet(`/products/${id}`);

export const getCategories = () => apiGet("/categories");

export const getBrands = () => apiGet("/brands");

export const sendOtp = (phone, options = {}) =>
  apiPost("/auth/send-otp", {
    phone,
    ...(options?.purpose ? { purpose: options.purpose } : {}),
  });

export const verifyOtp = (phone, otp) =>
  apiPost("/auth/verify-otp", { phone, otp });

export const loginWithPassword = (email, password) =>
  apiPost("/auth/login", { email, password });

export const sendPasswordResetOtp = (phone) =>
  apiPost("/auth/password-reset/send-otp", { phone });

export const verifyPasswordResetOtp = (phone, otp) =>
  apiPost("/auth/password-reset/verify-otp", { phone, otp });

export const completePasswordReset = (tempToken, data) =>
  fetchWithFallback(`/auth/password-reset/complete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tempToken}`,
    },
    body: JSON.stringify(data),
  }).then((r) => parseResponse(r));

export const completeRegistration = (tempToken, data) =>
  fetchWithFallback(`/auth/complete-registration`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tempToken}`,
    },
    body: JSON.stringify(data),
  }).then((r) => parseResponse(r));

export const getMe = () => apiGet("/auth/me");

export const getCart = () => apiGet("/cart");

export const addToCart = (productId, quantity = 1) =>
  apiPost("/cart/add", { productId, quantity });

export const updateCartQty = (productId, quantity) =>
  apiPut("/cart/update", { productId, quantity });

export const removeFromCart = (productId) =>
  apiDelete(`/cart/remove/${productId}`);

export const clearCart = () => apiDelete("/cart/clear");

export const getWishlist = () => apiGet("/wishlist");

export const toggleWishlistApi = (productId) =>
  apiPost("/wishlist/toggle", { productId });

export const clearWishlistApi = () => apiDelete("/wishlist/clear");

export const updateProfile = (data) => apiPut("/auth/me", data);

export const submitKyc = async (formData) => {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("token") : null;
  if (!token) throw new Error("Not authenticated");
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 180000);
  let res;
  try {
    res = await fetchWithFallback(`/auth/kyc`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(
        "Upload timed out. Please use smaller files and try again.",
      );
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
  return parseFetchResponse(res, "KYC submission");
};

export const getWallet = () => apiGet("/wallet");

export const getMyOrders = (params = {}) => {
  const clean = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v != null && v !== ""),
  );
  const q = new URLSearchParams(clean).toString();
  return apiGet(`/orders/my${q ? `?${q}` : ""}`);
};

export const getOrderTracking = (orderId) =>
  apiGet(`/orders/${orderId}/tracking`);

export const checkServiceability = (pincode, weight = 0.5) =>
  apiGet(`/orders/serviceability/${pincode}?weight=${weight}`);

export const getMarketingBanners = () => apiGet("/marketing/banners");

export const createWalletRechargeOrder = (amount) =>
  apiPost("/wallet/recharge", { amount });

export const verifyWalletRecharge = (data) =>
  apiPost("/wallet/recharge/verify", data);

export const getAddresses = () => apiGet("/addresses");

export const addAddress = (data) => apiPost("/addresses", data);

export const getMinimumCheckoutAmount = () =>
  apiGet("/config/minimum-checkout-amount");

export const createPaymentOrder = (data) =>
  apiPost("/payment/create-order", data || {});

export const verifyPayment = (data) => apiPost("/payment/verify-payment", data);

export const getPaymentStatus = (razorpayOrderId) =>
  apiGet(
    `/payment/status/${encodeURIComponent(String(razorpayOrderId || "").trim())}`,
  );

// --- Support API ---

export const getMySupportTickets = () => apiGet("/support/tickets");

export const getSupportTicketById = (id) => apiGet(`/support/tickets/${id}`);

export const getNotificationState = () => apiGet("/notifications/state");

export const markNotificationsRead = (timestamp = Date.now()) =>
  apiPut("/notifications/read", { timestamp });

export const deleteNotification = (id) =>
  apiDelete(`/notifications/${encodeURIComponent(String(id || ""))}`);

export const deleteNotifications = (ids = []) =>
  apiPost("/notifications/delete", { ids });

export const createSupportTicket = (data) =>
  apiPost("/support/tickets", {
    message: data.message,
    subject: data.subject,
    category: data.category || data.problemType,
    priority: data.priority,
    contactName: data.contactName,
    contactPhone: data.contactPhone,
    contactEmail: data.contactEmail,
    attachment: data.attachment,
  }).then((res) => res.data);

export const sendSupportMessage = (ticketId, body, attachment) =>
  apiPost(`/support/tickets/${ticketId}/messages`, {
    body,
    ...(attachment && { attachment }),
  });

export const getPolicies = () => apiGet("/config/policies");
