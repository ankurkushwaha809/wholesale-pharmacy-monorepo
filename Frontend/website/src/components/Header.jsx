"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { useAppContext } from "@/context/context";
import {
  ClipboardList,
  Heart,
  ShoppingCart,
  ChevronDown,
  Smartphone,
  X,
  Search,
  Bell,
  BadgePercent,
  CreditCard,
  PackageCheck,
  Package,
  RotateCcw,
  MessageCircle,
  ShieldCheck,
  Star,
  Truck,
  Trash2,
  CheckSquare,
  Square,
} from "lucide-react";
import Image from "next/image";
import * as api from "@/api";
import {
  formatOrderNumber,
  getOrderProgressLabel,
  getOrderStatusClasses,
  normalizeOrderStatus,
} from "@/utils/orders";
import {
  NOTIFICATION_FILTERS,
  buildNotifications,
  countUnreadNotifications,
  filterNotifications,
  formatNotificationDate,
  getNotificationIconType,
} from "@/utils/notifications";
import {
  getProductSlug,
  normalizeProduct,
  normalizeProducts,
} from "@/utils/product";

// Suggestion logic from mobile app
function getSuggestionFromName(name) {
  if (!name || typeof name !== "string") return "";
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 2) return name.trim();
  return parts.slice(0, 2).join(" ");
}

const ORDER_HISTORY_CACHE_TTL_MS = 60 * 1000;

export default function Header() {
  const router = useRouter();
  const historyRef = useRef(null);
  const accountRef = useRef(null);
  const orderHistoryCacheRef = useRef({
    token: null,
    fetchedAt: 0,
    orders: [],
  });
  const orderHistoryRequestRef = useRef(null);
  const [isOrderHistoryOpen, setIsOrderHistoryOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [orderHistory, setOrderHistory] = useState([]);
  const [orderHistoryLoading, setOrderHistoryLoading] = useState(false);
  const [orderHistoryError, setOrderHistoryError] = useState("");
  const [searchText, setSearchText] = useState("");
  const [searchSuggestions, setSearchSuggestions] = useState([]);
  const [searchNameSuggestions, setSearchNameSuggestions] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
  const [notificationFilter, setNotificationFilter] = useState("all");
  const [selectedNotificationIds, setSelectedNotificationIds] = useState([]);
  const [notificationBanners, setNotificationBanners] = useState([]);
  const [wishlistProductDetails, setWishlistProductDetails] = useState([]);
  const searchRef = useRef(null);
  const mobileSearchRef = useRef(null);
  const notificationRef = useRef(null);
  const {
    cartItems,
    cartUpdatedAt,
    wishlistItems,
    user,
    token,
    logout,
    getProducts,
    getProductById,
    getMarketingBanners,
    supportTickets,
    fetchSupportTickets,
    refreshUser,
    notificationLastSeenAt,
    dismissedNotificationIds,
    markNotificationsSeen,
    dismissNotification,
    dismissNotifications,
  } = useAppContext();
  const cartCount = cartItems?.reduce((s, i) => s + (i.qty || 0), 0) ?? 0;
  const wishlistCount = wishlistItems?.length ?? 0;

  const loadOrderHistory = useCallback(
    async (force = false) => {
      if (!token) return;

      const now = Date.now();
      const cached = orderHistoryCacheRef.current;
      const hasFreshCache =
        !force &&
        cached.token === token &&
        Array.isArray(cached.orders) &&
        now - Number(cached.fetchedAt || 0) < ORDER_HISTORY_CACHE_TTL_MS;

      if (hasFreshCache) {
        setOrderHistory(cached.orders);
        setOrderHistoryError("");
        return;
      }

      if (orderHistoryRequestRef.current) {
        await orderHistoryRequestRef.current;
        return;
      }

      setOrderHistoryLoading(true);
      setOrderHistoryError("");

      const requestPromise = (async () => {
        const resp = await api.getMyOrders({ limit: 10, skip: 0 });
        // Support both old (array) and new ({orders}) API shape
        const orders = Array.isArray(resp)
          ? resp
          : Array.isArray(resp.orders)
            ? resp.orders
            : [];
        orderHistoryCacheRef.current = {
          token,
          fetchedAt: Date.now(),
          orders,
        };
        setOrderHistory(orders);
      })();

      orderHistoryRequestRef.current = requestPromise;

      try {
        await requestPromise;
      } catch (error) {
        setOrderHistory([]);
        setOrderHistoryError("Unable to load order history");
      } finally {
        if (orderHistoryRequestRef.current === requestPromise) {
          orderHistoryRequestRef.current = null;
        }
        setOrderHistoryLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    orderHistoryCacheRef.current = { token: null, fetchedAt: 0, orders: [] };
    orderHistoryRequestRef.current = null;
    if (!token) {
      setOrderHistory([]);
      setOrderHistoryError("");
    }
  }, [token]);

  useEffect(() => {
    if (!isOrderHistoryOpen) return;
    loadOrderHistory();
  }, [isOrderHistoryOpen, loadOrderHistory]);

  useEffect(() => {
    const query = searchText.trim();
    if (!query) {
      setSearchSuggestions([]);
      setSearchLoading(false);
      setIsSearchOpen(false);
      return;
    }

    const timerId = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const result = await getProducts({ search: query, limit: 10 });
        const rawList = Array.isArray(result)
          ? result
          : Array.isArray(result?.products)
            ? result.products
            : Array.isArray(result?.data)
              ? result.data
              : [];
        const normalized = normalizeProducts(rawList);
        setSearchSuggestions(normalized.slice(0, 6));

        // Partial name suggestions (like mobile)
        const seen = new Set();
        const arr = [];
        for (const p of normalized) {
          const s = getSuggestionFromName(p.name);
          if (s && !seen.has(s.toLowerCase())) {
            seen.add(s.toLowerCase());
            arr.push(s);
            if (arr.length >= 5) break;
          }
        }
        setSearchNameSuggestions(arr);
        setIsSearchOpen(true);
      } catch {
        setSearchSuggestions([]);
        setSearchNameSuggestions([]);
      } finally {
        setSearchLoading(false);
      }
    }, 80);

    return () => clearTimeout(timerId);
  }, [searchText, getProducts]);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (historyRef.current && !historyRef.current.contains(event.target)) {
        setIsOrderHistoryOpen(false);
      }

      if (accountRef.current && !accountRef.current.contains(event.target)) {
        setIsAccountMenuOpen(false);
      }

      const clickedOutsideDesktop =
        searchRef.current && !searchRef.current.contains(event.target);
      const clickedOutsideMobile =
        mobileSearchRef.current &&
        !mobileSearchRef.current.contains(event.target);

      if (clickedOutsideDesktop && clickedOutsideMobile) {
        setIsSearchOpen(false);
      }

      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target)
      ) {
        setIsNotificationsOpen(false);
      }
    };

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsOrderHistoryOpen(false);
        setIsAccountMenuOpen(false);
        setIsSearchOpen(false);
        setIsNotificationsOpen(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const confirmLogout = useCallback(() => {
    toast.custom(
      (t) => (
        <div
          className={`w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_18px_48px_rgba(15,23,42,0.18)] transition-all ${t.visible ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}
        >
          <p className="text-sm font-semibold text-slate-900">
            Logout confirmation
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Are you sure you want to logout?
          </p>

          <div className="mt-4 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => toast.dismiss(t.id)}
              className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                toast.dismiss(t.id);
                logout();
                setIsAccountMenuOpen(false);
              }}
              className="rounded-full bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700"
            >
              Logout
            </button>
          </div>
        </div>
      ),
      { duration: Infinity, position: "top-center" },
    );
  }, [logout]);

  const recentOrders = orderHistory;

  const notifications = useMemo(
    () =>
      buildNotifications({
        orders: orderHistory,
        supportTickets,
        user,
        cartItems,
        cartUpdatedAt,
        wishlistItems,
        wishlistProducts: wishlistProductDetails,
        banners: notificationBanners,
        limit: 20,
      }),
    [
      orderHistory,
      supportTickets,
      user,
      cartItems,
      cartUpdatedAt,
      wishlistItems,
      wishlistProductDetails,
      notificationBanners,
    ],
  );

  const visibleNotifications = useMemo(
    () =>
      filterNotifications({
        notifications,
        dismissedIds: dismissedNotificationIds,
        filter: notificationFilter,
        lastSeenAt: notificationLastSeenAt,
      }),
    [
      notifications,
      dismissedNotificationIds,
      notificationFilter,
      notificationLastSeenAt,
    ],
  );

  const unreadCount = useMemo(() => {
    if (!token) return 0;
    return countUnreadNotifications({
      notifications,
      dismissedIds: dismissedNotificationIds,
      lastSeenAt: notificationLastSeenAt,
    });
  }, [notifications, dismissedNotificationIds, notificationLastSeenAt, token]);

  const markNotificationsRead = useCallback(() => {
    markNotificationsSeen(Date.now());
  }, [markNotificationsSeen]);

  const markSingleNotificationRead = useCallback(
    (createdAt) => {
      markNotificationsSeen(Number(createdAt || 0));
    },
    [markNotificationsSeen],
  );

  const deleteNotification = useCallback(
    (id) => {
      dismissNotification(id);
      setSelectedNotificationIds((prev) =>
        prev.filter((entry) => entry !== id),
      );
    },
    [dismissNotification],
  );

  const deleteSelectedNotifications = useCallback(() => {
    if (selectedNotificationIds.length === 0) return;
    dismissNotifications(selectedNotificationIds);
    setSelectedNotificationIds([]);
  }, [dismissNotifications, selectedNotificationIds]);

  const toggleSelectNotification = useCallback((id) => {
    setSelectedNotificationIds((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id],
    );
  }, []);

  const toggleSelectAllVisible = useCallback(() => {
    const visibleIds = visibleNotifications.map((item) => item.id);
    if (visibleIds.length === 0) return;
    const allSelected = visibleIds.every((id) =>
      selectedNotificationIds.includes(id),
    );
    if (allSelected) {
      setSelectedNotificationIds((prev) =>
        prev.filter((id) => !visibleIds.includes(id)),
      );
      return;
    }
    setSelectedNotificationIds((prev) =>
      Array.from(new Set([...prev, ...visibleIds])),
    );
  }, [visibleNotifications, selectedNotificationIds]);

  const openNotifications = useCallback(async () => {
    const nextOpen = !isNotificationsOpen;
    setIsNotificationsOpen(nextOpen);
    if (!nextOpen || !token) return;

    setNotificationsLoading(true);
    setNotificationsError("");
    try {
      const wishlistLoaders = (
        Array.isArray(wishlistItems) ? wishlistItems : []
      )
        .slice(0, 8)
        .map((item) =>
          getProductById(item._id)
            .then((product) => normalizeProduct(product?.data || product))
            .catch(() => null),
        );
      const [, , , bannersResponse, wishlistProducts] = await Promise.all([
        loadOrderHistory(true),
        fetchSupportTickets(),
        typeof refreshUser === "function" ? refreshUser() : Promise.resolve(),
        typeof getMarketingBanners === "function"
          ? getMarketingBanners().catch(() => null)
          : Promise.resolve(null),
        Promise.all(wishlistLoaders),
      ]);
      const banners = Array.isArray(bannersResponse?.data)
        ? bannersResponse.data
        : Array.isArray(bannersResponse)
          ? bannersResponse
          : [];
      setNotificationBanners(banners);
      setWishlistProductDetails(wishlistProducts.filter(Boolean));
    } catch {
      setNotificationsError("Unable to load notifications");
    } finally {
      setNotificationsLoading(false);
    }
  }, [
    isNotificationsOpen,
    token,
    loadOrderHistory,
    fetchSupportTickets,
    refreshUser,
    getMarketingBanners,
    getProductById,
    wishlistItems,
  ]);

  const compactNotifications = useMemo(
    () => visibleNotifications.slice(0, 4),
    [visibleNotifications],
  );

  const onSearchSubmit = (event) => {
    event.preventDefault();
    if (searchSuggestions.length > 0) {
      handleSuggestionClick(searchSuggestions[0]);
    }
  };

  const handleSuggestionClick = (product) => {
    setIsSearchOpen(false);
    setSearchText("");
    router.push(`/products/${getProductSlug(product)}`);
  };

  const accountName = user
    ? user.name || user.firstName || user.username || user.email || "Account"
    : "Login";
  const accountInitial = accountName.charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-50 shadow-[0_8px_22px_rgba(4,29,67,0.28)]">
      <div className="border-b border-[#b7c6d6] bg-[#d9e2ec]">
        <p className="mx-auto max-w-7xl px-4 py-1.5 text-center text-[11px] font-semibold tracking-wide text-slate-600 md:text-xs">
          <PackageCheck className="mr-1 inline-block h-4 w-4 align-text-bottom text-slate-600" />
          Shiprocket Delivery announcement in-store
        </p>
      </div>

      <div className="bg-[#0b3d73]">
        <div className="mx-auto max-w-7xl px-4 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 md:gap-3">
              <Link
                href="/"
                className="relative shrink-0 overflow-hidden rounded-2xl border border-[#8dd3f3]/70 bg-[linear-gradient(135deg,#f7fdff_0%,#e5f6ff_45%,#d7f0ff_100%)] px-3 py-1.5 shadow-[0_10px_22px_rgba(2,34,73,0.28)] ring-1 ring-[#9bdcf9]/70 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(2,34,73,0.34)]"
              >
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_12%_18%,rgba(255,255,255,0.92),transparent_42%)]" />
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_88%_90%,rgba(14,165,233,0.24),transparent_48%)]" />
                <Image
                  src="/Kure.png"
                  width={170}
                  height={18}
                  alt="Kuremedi"
                  className="relative h-auto w-30 drop-shadow-[0_1px_0_rgba(255,255,255,0.75)] md:w-38"
                />
              </Link>

              <div
                className="relative hidden min-w-0 flex-1 md:block"
                ref={searchRef}
              >
                <form
                  onSubmit={onSearchSubmit}
                  className="flex min-w-0 items-center rounded-md border border-[#1f4f84] bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]"
                >
                  <div className="flex min-w-0 flex-1 items-center px-3">
                    <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <input
                      type="text"
                      value={searchText}
                      onFocus={() => {
                        if (searchText.trim()) setIsSearchOpen(true);
                      }}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="Search medicine name..."
                      className="h-8 w-full bg-transparent px-2 text-[13px] text-slate-700 outline-none placeholder:text-slate-400"
                    />
                  </div>
                  <button
                    type="submit"
                    className="m-1 inline-flex h-6 items-center justify-center rounded-md bg-[#f2f7fb] px-2 text-slate-500 hover:bg-[#e8eef7] hover:text-slate-700"
                    aria-label="Search"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                </form>

                {isSearchOpen && searchText.trim() && (
                  <div className="absolute left-0 top-full mt-2 w-full z-50 rounded-lg border border-slate-200 bg-white shadow-[0_10px_40px_rgba(0,0,0,0.1)] overflow-hidden">
                    {searchLoading ? (
                      <div className="p-4 text-center text-sm font-medium text-slate-500">
                        <div className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600 mr-2 align-middle"></div>
                        Searching...
                      </div>
                    ) : searchSuggestions.length > 0 ? (
                      <ul className="max-h-[60vh] overflow-y-auto py-1">
                        {searchSuggestions.slice(0, 5).map((product, idx) => (
                          <li key={`suggestion-${product._id || idx}`}>
                            <button
                              type="button"
                              onClick={() => handleSuggestionClick(product)}
                              className="w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50 border-b border-slate-50 last:border-0 flex items-center gap-3 transition-colors group"
                            >
                              <Search className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-blue-500 transition-colors" />
                              <span className="truncate text-slate-700 font-semibold group-hover:text-blue-700">
                                {product.name || product.productName}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="p-4 text-center text-sm font-medium text-slate-500">
                        No products found for &quot;{searchText}&quot;
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-white md:gap-2">
              <div className="relative" ref={notificationRef}>
                <button
                  type="button"
                  onClick={openNotifications}
                  className="relative p-1.5 text-white/90 transition-colors hover:text-white"
                  aria-label="Notifications"
                  aria-expanded={isNotificationsOpen}
                >
                  <Bell className="h-4.5 w-4.5" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 h-4 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] font-semibold leading-4 text-white">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>

                {isNotificationsOpen && (
                  <div className="absolute right-0 top-full z-50 mt-3 w-[min(24rem,calc(100vw-1.25rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
                    <div className="border-b border-slate-100 px-3.5 py-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[13px] font-semibold text-slate-950">
                            Notifications
                          </p>
                          <p className="text-[11px] leading-4 text-slate-500">
                            Orders, payments, shipping, offers, and support
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={markNotificationsRead}
                          disabled={!token || unreadCount === 0}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"
                        >
                          Mark all read
                        </button>
                      </div>

                      {token ? (
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1">
                            {NOTIFICATION_FILTERS.map((entry) => (
                              <button
                                key={entry.key}
                                type="button"
                                onClick={() => {
                                  setNotificationFilter(entry.key);
                                  setSelectedNotificationIds([]);
                                }}
                                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  notificationFilter === entry.key
                                    ? "bg-sky-100 text-sky-700"
                                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                                }`}
                              >
                                {entry.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={toggleSelectAllVisible}
                              disabled={visibleNotifications.length === 0}
                              className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:text-slate-300"
                              title="Select visible notifications"
                            >
                              {visibleNotifications.length > 0 &&
                              visibleNotifications.every((item) =>
                                selectedNotificationIds.includes(item.id),
                              ) ? (
                                <CheckSquare className="h-3.5 w-3.5" />
                              ) : (
                                <Square className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={deleteSelectedNotifications}
                              disabled={selectedNotificationIds.length === 0}
                              className="rounded-md p-1 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:text-slate-300"
                              title="Delete selected notifications"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>

                    <div className="max-h-68 space-y-1.5 overflow-y-auto p-2">
                      {!token ? (
                        <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-3.5 text-center">
                          <p className="text-xs font-medium text-gray-700">
                            Login to view notifications.
                          </p>
                          <Link
                            href="/login"
                            onClick={() => setIsNotificationsOpen(false)}
                            className="mt-2.5 inline-flex items-center justify-center rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
                          >
                            Login
                          </Link>
                        </div>
                      ) : notificationsLoading ? (
                        <div className="space-y-2">
                          {[0, 1, 2].map((item) => (
                            <div
                              key={item}
                              className="animate-pulse rounded-2xl border border-gray-100 bg-gray-50 p-3.5"
                            >
                              <div className="h-3.5 w-40 rounded bg-gray-200" />
                              <div className="mt-2 h-2.5 w-56 rounded bg-gray-200" />
                            </div>
                          ))}
                        </div>
                      ) : notificationsError ? (
                        <div className="rounded-2xl border border-rose-100 bg-rose-50 p-3.5 text-xs text-rose-700">
                          {notificationsError}
                        </div>
                      ) : visibleNotifications.length === 0 ? (
                        <div className="rounded-2xl border border-gray-100 bg-gray-50 p-3.5 text-center text-xs text-gray-500">
                          {notifications.length === 0
                            ? "No notifications yet."
                            : "No notifications match this filter."}
                        </div>
                      ) : (
                        compactNotifications.map((item) => {
                          const isUnread =
                            item.createdAt > notificationLastSeenAt;
                          const isSelected = selectedNotificationIds.includes(
                            item.id,
                          );
                          const iconClass = isUnread
                            ? "text-sky-600"
                            : "text-slate-400";
                          const iconType = getNotificationIconType(item);
                          const Icon =
                            iconType === "support"
                              ? MessageCircle
                              : iconType === "kyc"
                                ? ShieldCheck
                                : iconType === "payment"
                                  ? CreditCard
                                  : iconType === "shipping"
                                    ? Truck
                                    : iconType === "refund"
                                      ? RotateCcw
                                      : iconType === "review"
                                        ? Star
                                        : iconType === "cart"
                                          ? ShoppingCart
                                          : iconType === "wishlist"
                                            ? Heart
                                            : iconType === "offer"
                                              ? BadgePercent
                                              : Package;

                          return (
                            <div
                              key={item.id}
                              className={`rounded-xl border p-2 shadow-sm transition-colors ${
                                isUnread
                                  ? "border-sky-200 bg-sky-50/40 hover:bg-sky-50"
                                  : "border-gray-100 bg-white hover:bg-gray-50"
                              } ${isSelected ? "ring-2 ring-sky-300" : ""}`}
                            >
                              <div className="flex items-start gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleSelectNotification(item.id)
                                  }
                                  className="mt-0.5 rounded-md p-0.5 text-slate-500 hover:bg-white hover:text-sky-700"
                                  title="Select notification"
                                >
                                  {isSelected ? (
                                    <CheckSquare className="h-3.5 w-3.5" />
                                  ) : (
                                    <Square className="h-3.5 w-3.5" />
                                  )}
                                </button>
                                <div
                                  className={`mt-0.5 rounded-lg bg-slate-100 p-1 ${iconClass}`}
                                >
                                  <Icon className="h-3 w-3" />
                                </div>

                                {typeof item.thumb === "string" &&
                                item.thumb.trim() !== "" ? (
                                  <Image
                                    src={item.thumb}
                                    alt="Notification"
                                    width={36}
                                    height={36}
                                    unoptimized
                                    className="h-9 w-9 rounded-lg border border-gray-100 object-cover"
                                  />
                                ) : null}

                                <Link
                                  href={item.href}
                                  onClick={() => {
                                    markSingleNotificationRead(item.createdAt);
                                    setIsNotificationsOpen(false);
                                  }}
                                  className="min-w-0 flex-1"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="truncate text-[12px] font-semibold text-gray-900">
                                      {item.title}
                                    </p>
                                    <span
                                      className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${item.badgeClass}`}
                                    >
                                      {item.badgeText || "Order"}
                                    </span>
                                  </div>
                                  <p className="mt-0.5 truncate text-[10px] text-gray-700">
                                    {item.message}
                                  </p>
                                  {item.detail ? (
                                    <p className="mt-0.5 text-[9px] text-gray-500">
                                      {item.detail}
                                    </p>
                                  ) : null}
                                  <p className="mt-0.5 text-[9px] text-gray-500">
                                    {formatNotificationDate(item.createdAt)}
                                  </p>
                                </Link>

                                <button
                                  type="button"
                                  onClick={() => deleteNotification(item.id)}
                                  className="mt-0.5 rounded-md p-0.5 text-rose-600 hover:bg-rose-50"
                                  title="Delete notification"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="border-t border-gray-100 p-2.5">
                      <Link
                        href="/notifications"
                        onClick={() => setIsNotificationsOpen(false)}
                        className="block rounded-xl bg-sky-50 px-3 py-1.5 text-center text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100"
                      >
                        Explore more notifications
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              <div className="relative hidden md:block" ref={historyRef}>
                <button
                  type="button"
                  onClick={() => setIsOrderHistoryOpen((prev) => !prev)}
                  className="relative p-1.5 text-white/90 transition-colors hover:text-white"
                  aria-label="Open order history"
                  aria-expanded={isOrderHistoryOpen}
                >
                  <ClipboardList className="h-4.5 w-4.5" />
                </button>

                {isOrderHistoryOpen && (
                  <div className="absolute right-0 top-full z-50 mt-3 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3.5">
                      <div>
                        <p className="text-sm font-extrabold tracking-tight text-slate-900">
                          Order history
                        </p>
                        <p className="text-xs font-medium text-slate-500">
                          Recent delivery updates
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsOrderHistoryOpen(false)}
                        className="rounded-full p-2 text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-700"
                        aria-label="Close order history"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="max-h-88 space-y-3 overflow-y-auto p-3">
                      {!token ? (
                        <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-4 text-center">
                          <p className="text-sm font-semibold text-slate-700">
                            Login to view your order history.
                          </p>
                          <Link
                            href="/login"
                            className="mt-3 inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
                          >
                            Login
                          </Link>
                        </div>
                      ) : orderHistoryLoading ? (
                        <div className="space-y-3">
                          {[0, 1, 2].map((item) => (
                            <div
                              key={item}
                              className="animate-pulse rounded-2xl border border-gray-100 bg-gray-50 p-4"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 flex-1 space-y-2">
                                  <div className="h-4 w-32 rounded bg-gray-200" />
                                  <div className="h-3 w-40 rounded bg-gray-200" />
                                </div>
                                <div className="h-6 w-20 rounded-full bg-gray-200" />
                              </div>
                              <div className="mt-3 h-3 w-24 rounded bg-gray-200" />
                            </div>
                          ))}
                        </div>
                      ) : orderHistoryError ? (
                        <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">
                          {orderHistoryError}
                        </div>
                      ) : recentOrders.length === 0 ? (
                        <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4 text-center text-sm text-gray-500">
                          No orders yet.
                        </div>
                      ) : (
                        recentOrders.map((order) => {
                          const status = normalizeOrderStatus(order.status);
                          const items = Array.isArray(order.items)
                            ? order.items
                            : [];
                          const firstItemNames = items
                            .slice(0, 2)
                            .map(
                              (item) => item?.productName || "Ordered product",
                            )
                            .join(", ");
                          const extraCount = Math.max(0, items.length - 2);

                          return (
                            <Link
                              key={order._id}
                              href="/ordered-products"
                              onClick={() => setIsOrderHistoryOpen(false)}
                              className={`group block rounded-2xl border p-3 shadow-sm transition ${status === "CANCELLED" ? "border-rose-100 bg-white hover:border-rose-200" : "border-gray-100 bg-white hover:border-sky-200"} hover:bg-sky-50/40`}
                            >
                              <div className="flex items-start gap-2.5">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 p-1.5 text-sky-600">
                                  <PackageCheck className="h-4.5 w-4.5" />
                                </div>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="truncate text-[13px] font-semibold text-slate-900">
                                        Order #{formatOrderNumber(order._id)}
                                      </p>
                                      <p className="mt-1 truncate text-[11px] text-slate-700">
                                        {firstItemNames || "Ordered product"}
                                      </p>
                                    </div>
                                    <span
                                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${getOrderStatusClasses(status)}`}
                                    >
                                      {getOrderProgressLabel(status)}
                                    </span>
                                  </div>

                                  <p className="mt-1 text-[10px] text-slate-500">
                                    {formatNotificationDate(order.createdAt)}
                                    {extraCount > 0
                                      ? ` +${extraCount} more`
                                      : ""}
                                  </p>
                                </div>
                              </div>
                            </Link>
                          );
                        })
                      )}
                    </div>

                    <div className="border-t border-gray-100 p-2.5">
                      <Link
                        href="/ordered-products"
                        onClick={() => setIsOrderHistoryOpen(false)}
                        className="block rounded-xl bg-sky-50 px-3 py-1.5 text-center text-xs font-semibold text-sky-700 transition-colors hover:bg-sky-100"
                      >
                        Explore more orders
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              <Link
                href="/app"
                target="_blank"
                rel="noopener noreferrer"
                className="relative hidden items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white transition-all hover:bg-white/20 hover:scale-[1.02] active:scale-[0.98] md:inline-flex border border-white/10 shadow-sm"
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Download App</span>
              </Link>

              <Link
                href="/wishlist"
                className="relative hidden p-1.5 text-white/90 transition-colors hover:text-white md:block"
                aria-label="Wishlist"
              >
                <Heart className="h-4.5 w-4.5" />
                {wishlistCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 h-4 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] font-semibold leading-4 text-white">
                    {wishlistCount}
                  </span>
                )}
              </Link>

              <div className="relative" ref={accountRef}>
                {token ? (
                  <button
                    type="button"
                    onClick={() => setIsAccountMenuOpen((prev) => !prev)}
                    className="relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-1.5 py-0.5 text-[12px] font-semibold text-slate-100 transition-colors hover:text-white"
                    aria-label="Open account menu"
                    aria-expanded={isAccountMenuOpen}
                  >
                    <span className="hidden md:inline">{accountName}</span>
                    <span className="hidden h-6 w-6 items-center justify-center rounded-full bg-[#f0f5fb] text-[11px] font-bold text-[#234e82] md:inline-flex">
                      {accountInitial || "A"}
                    </span>
                    <ChevronDown className="hidden h-3 w-3 md:inline" />
                  </button>
                ) : (
                  <Link
                    href="/login"
                    className="relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-1.5 py-0.5 text-[12px] font-semibold text-slate-100 transition-colors hover:text-white"
                  >
                    <span className="hidden md:inline">Login</span>
                    <span className="hidden h-6 w-6 items-center justify-center rounded-full bg-[#f0f5fb] text-[11px] font-bold text-[#234e82] md:inline-flex">
                      {accountInitial || "A"}
                    </span>
                    <ChevronDown className="hidden h-3 w-3 md:inline" />
                  </Link>
                )}

                {token && isAccountMenuOpen ? (
                  <div className="absolute right-0 top-full z-50 mt-3 w-48 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_48px_rgba(15,23,42,0.16)]">
                    <Link
                      href="/profile"
                      onClick={() => setIsAccountMenuOpen(false)}
                      className="block px-4 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-sky-50 hover:text-sky-700"
                    >
                      Profile view
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAccountMenuOpen(false);
                        confirmLogout();
                      }}
                      className="block w-full px-4 py-3 text-left text-sm font-semibold text-rose-600 transition-colors hover:bg-rose-50"
                    >
                      Logout
                    </button>
                  </div>
                ) : null}
              </div>

              <Link
                href="/cart"
                className="relative hidden items-center gap-1.5 p-1.5 text-[12px] font-semibold text-white transition-colors hover:text-sky-100 md:inline-flex"
              >
                <ShoppingCart className="h-4.5 w-4.5" />
                {cartCount > 0 && (
                  <span className="absolute -right-2 -top-1 h-4 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] font-semibold leading-4 text-white">
                    {cartCount}
                  </span>
                )}
              </Link>
            </div>
          </div>

          <div
            className="mt-2 flex items-center gap-2 md:hidden"
            ref={mobileSearchRef}
          >
            <div className="relative min-w-0 flex-1">
              <form
                onSubmit={onSearchSubmit}
                className="flex min-w-0 flex-1 items-center rounded-md border border-[#1f4f84] bg-white"
              >
                <div className="flex min-w-0 flex-1 items-center px-3">
                  <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <input
                    type="text"
                    value={searchText}
                    onFocus={() => {
                      if (searchText.trim()) setIsSearchOpen(true);
                    }}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search medicine..."
                    className="h-9 w-full bg-transparent px-2 text-[13px] text-slate-700 outline-none placeholder:text-slate-400"
                  />
                </div>
                <button
                  type="submit"
                  className="m-1 inline-flex h-7 items-center justify-center rounded-md bg-[#f2f7fb] px-2 text-slate-500"
                  aria-label="Search"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              </form>
              {isSearchOpen && searchText.trim() && (
                <div className="absolute left-0 top-full mt-2 w-full z-50 rounded-lg border border-slate-200 bg-white shadow-[0_10px_40px_rgba(0,0,0,0.1)] overflow-hidden">
                  {searchLoading ? (
                    <div className="p-4 text-center text-sm font-medium text-slate-500">
                      <div className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600 mr-2 align-middle"></div>
                      Searching...
                    </div>
                  ) : searchSuggestions.length > 0 ? (
                    <ul className="max-h-[60vh] overflow-y-auto py-1">
                      {searchSuggestions.slice(0, 5).map((product, idx) => (
                        <li key={`mobile-suggestion-${product._id || idx}`}>
                          <button
                            type="button"
                            onClick={() => handleSuggestionClick(product)}
                            className="w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50 border-b border-slate-50 last:border-0 flex items-center gap-3 transition-colors group"
                          >
                            <Search className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-blue-500 transition-colors" />
                            <span className="truncate text-slate-700 font-semibold group-hover:text-blue-700">
                              {product.name || product.productName}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="p-4 text-center text-sm font-medium text-slate-500">
                      No products found for &quot;{searchText}&quot;
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
