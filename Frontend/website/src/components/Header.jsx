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
import { useAppContext } from "@/context/context";
import {
  ClipboardList,
  Heart,
  ShoppingCart,
  User,
  ChevronDown,
  X,
  Search,
  Bell,
  PackageCheck,
  Package,
  MessageCircle,
  ShieldCheck,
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
  getCategorySlug,
  getProductSlug,
  normalizeProducts,
} from "@/utils/product";

const ORDER_HISTORY_CACHE_TTL_MS = 60 * 1000;
const DISMISSED_NOTIFICATION_IDS_STORAGE_PREFIX =
  "lucent.website.headerDismissedNotificationIds:";

export default function Header() {
  const router = useRouter();
  const historyRef = useRef(null);
  const orderHistoryCacheRef = useRef({
    token: null,
    fetchedAt: 0,
    orders: [],
  });
  const orderHistoryRequestRef = useRef(null);
  const [isOrderHistoryOpen, setIsOrderHistoryOpen] = useState(false);
  const [orderHistory, setOrderHistory] = useState([]);
  const [orderHistoryLoading, setOrderHistoryLoading] = useState(false);
  const [orderHistoryError, setOrderHistoryError] = useState("");
  const [searchText, setSearchText] = useState("");
  const [headerCategories, setHeaderCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false);
  const [searchSuggestions, setSearchSuggestions] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
  const [notificationFilter, setNotificationFilter] = useState("all");
  const [dismissedNotificationIds, setDismissedNotificationIds] = useState([]);
  const [selectedNotificationIds, setSelectedNotificationIds] = useState([]);
  const categoriesRef = useRef(null);
  const searchRef = useRef(null);
  const mobileSearchRef = useRef(null);
  const notificationRef = useRef(null);
  const {
    cartItems,
    wishlistItems,
    user,
    token,
    getCategories,
    getProducts,
    supportTickets,
    fetchSupportTickets,
    refreshUser,
    notificationLastSeenAt,
    markNotificationsSeen,
  } = useAppContext();
  const cartCount = cartItems?.reduce((s, i) => s + (i.qty || 0), 0) ?? 0;
  const wishlistCount = wishlistItems?.length ?? 0;
  const dismissedNotificationStorageKey = token
    ? `${DISMISSED_NOTIFICATION_IDS_STORAGE_PREFIX}${token}`
    : null;

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!dismissedNotificationStorageKey) {
      setDismissedNotificationIds([]);
      return;
    }

    const rawValue = localStorage.getItem(dismissedNotificationStorageKey);
    if (!rawValue) {
      setDismissedNotificationIds([]);
      return;
    }

    try {
      const parsed = JSON.parse(rawValue);
      setDismissedNotificationIds(
        Array.isArray(parsed) ? parsed.filter(Boolean) : [],
      );
    } catch {
      setDismissedNotificationIds([]);
    }
  }, [dismissedNotificationStorageKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!dismissedNotificationStorageKey) return;

    if (dismissedNotificationIds.length > 0) {
      localStorage.setItem(
        dismissedNotificationStorageKey,
        JSON.stringify(dismissedNotificationIds),
      );
      return;
    }

    localStorage.removeItem(dismissedNotificationStorageKey);
  }, [dismissedNotificationIds, dismissedNotificationStorageKey]);

  const formatDateStable = (dateLike) => {
    if (!dateLike) return "Recent order";
    const d = new Date(dateLike);
    if (Number.isNaN(d.getTime())) return "Recent order";
    return d.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const getOrderThumb = (order) => {
    const firstItem = Array.isArray(order?.cartItems)
      ? order.cartItems[0]
      : null;
    const candidates = [
      firstItem?.image,
      firstItem?.productId?.image,
      firstItem?.productId?.images?.[0],
      firstItem?.product?.image,
      firstItem?.product?.images?.[0],
    ];

    for (const candidate of candidates) {
      const value = String(candidate || "").trim();
      if (!value) continue;
      return value;
    }

    return "";
  };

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
        const resp = await api.getMyOrders({ limit: 3, skip: 0 });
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
    let cancelled = false;

    const loadCategories = async () => {
      setCategoriesLoading(true);
      try {
        const categoryRes = await getCategories();
        const categoryList = Array.isArray(categoryRes?.data)
          ? categoryRes.data
          : Array.isArray(categoryRes)
            ? categoryRes
            : [];

        if (!cancelled) {
          setHeaderCategories(categoryList.filter((category) => category?._id));
        }
      } catch {
        if (!cancelled) setHeaderCategories([]);
      } finally {
        if (!cancelled) setCategoriesLoading(false);
      }
    };

    loadCategories();
    return () => {
      cancelled = true;
    };
  }, [getCategories]);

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
        const result = await getProducts({ search: query, limit: 6 });
        const rawList = Array.isArray(result)
          ? result
          : Array.isArray(result?.products)
            ? result.products
            : Array.isArray(result?.data)
              ? result.data
              : [];
        const normalized = normalizeProducts(rawList).slice(0, 6);
        setSearchSuggestions(normalized);
        setIsSearchOpen(true);
      } catch {
        setSearchSuggestions([]);
      } finally {
        setSearchLoading(false);
      }
    }, 260);

    return () => clearTimeout(timerId);
  }, [searchText, getProducts]);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (historyRef.current && !historyRef.current.contains(event.target)) {
        setIsOrderHistoryOpen(false);
      }

      if (
        categoriesRef.current &&
        !categoriesRef.current.contains(event.target)
      ) {
        setIsCategoriesOpen(false);
      }

      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setIsSearchOpen(false);
      }

      if (
        mobileSearchRef.current &&
        !mobileSearchRef.current.contains(event.target)
      ) {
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
        setIsCategoriesOpen(false);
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

  const recentOrders = orderHistory.slice(0, 3);

  const notifications = useMemo(() => {
    const orderNotifications = (Array.isArray(orderHistory) ? orderHistory : [])
      .slice(0, 4)
      .map((order) => {
        const createdAt = new Date(order?.createdAt || 0).getTime();
        const status = normalizeOrderStatus(order?.status);
        const itemCount = Array.isArray(order?.cartItems)
          ? order.cartItems.reduce(
              (sum, entry) => sum + Number(entry?.quantity || 0),
              0,
            )
          : 0;
        return {
          id: `order:${order?._id}`,
          type: "order",
          title: `Order #${formatOrderNumber(order?._id)}`,
          message: getOrderProgressLabel(status),
          detail: `${itemCount || 0} item${itemCount === 1 ? "" : "s"} · ₹${Number(order?.totalAmt || 0).toFixed(0)}`,
          createdAt,
          href: "/ordered-products",
          badgeClass: getOrderStatusClasses(status),
          badgeText: "Order",
          icon: "order",
          thumb: getOrderThumb(order),
        };
      });

    const supportNotifications = (
      Array.isArray(supportTickets) ? supportTickets : []
    )
      .slice(0, 6)
      .map((ticket) => {
        const updatedAt = new Date(
          ticket?.lastMessageAt || ticket?.updatedAt || ticket?.createdAt || 0,
        ).getTime();
        const status = String(ticket?.status || "OPEN").toUpperCase();
        const supportBadgeClass =
          status === "RESOLVED" || status === "CLOSED"
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : "border-amber-200 bg-amber-50 text-amber-700";

        return {
          id: `support:${ticket?._id}`,
          type: "support",
          title: `Ticket #${ticket?.ticketNo || "Support"}`,
          message: ticket?.subject || "Support ticket update",
          detail: "Customer support update",
          createdAt: updatedAt,
          href: "/support",
          badgeClass: supportBadgeClass,
          status,
          badgeText: status,
          icon: "support",
          thumb: "",
        };
      });

    const kycStatus = String(user?.kyc || "").toUpperCase();
    const kycNotification = (() => {
      if (kycStatus !== "APPROVED" && kycStatus !== "REJECTED") return null;

      const kycHistory = Array.isArray(user?.kycHistory) ? user.kycHistory : [];
      const matchingHistory = kycHistory
        .filter(
          (entry) => String(entry?.status || "").toUpperCase() === kycStatus,
        )
        .sort(
          (a, b) =>
            new Date(b?.changedAt || 0).getTime() -
            new Date(a?.changedAt || 0).getTime(),
        );

      const latestEntry = matchingHistory[0] || null;
      const changedAt = new Date(
        latestEntry?.changedAt || user?.updatedAt || user?.createdAt || 0,
      ).getTime();

      const rejectionReason =
        latestEntry?.rejectionReason || user?.kycRejectionReason || "";

      return {
        id: `kyc:${kycStatus}`,
        type: "kyc",
        title: kycStatus === "APPROVED" ? "KYC Approved" : "KYC Rejected",
        message:
          kycStatus === "APPROVED"
            ? "Your verification is complete. You can place orders now."
            : rejectionReason
              ? `Reason: ${rejectionReason}`
              : "Please update documents and resubmit KYC.",
        createdAt: changedAt,
        href: "/kyc",
        badgeClass:
          kycStatus === "APPROVED"
            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
            : "border-rose-200 bg-rose-50 text-rose-700",
        status: kycStatus,
        badgeText: kycStatus,
        icon: "kyc",
        thumb: "",
      };
    })();

    return [
      ...orderNotifications,
      ...supportNotifications,
      ...(kycNotification ? [kycNotification] : []),
    ]
      .filter((item) => Number.isFinite(item.createdAt) && item.createdAt > 0)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 8);
  }, [orderHistory, supportTickets, user]);

  const visibleNotifications = useMemo(() => {
    const dismissedSet = new Set(dismissedNotificationIds);
    const base = notifications.filter((item) => !dismissedSet.has(item.id));

    if (notificationFilter === "all") return base;
    if (notificationFilter === "unread") {
      return base.filter((item) => item.createdAt > notificationLastSeenAt);
    }

    return base.filter((item) => item.type === notificationFilter);
  }, [
    notifications,
    dismissedNotificationIds,
    notificationFilter,
    notificationLastSeenAt,
  ]);

  const unreadCount = useMemo(() => {
    if (!token) return 0;
    const dismissedSet = new Set(dismissedNotificationIds);
    return notifications.filter(
      (item) =>
        !dismissedSet.has(item.id) && item.createdAt > notificationLastSeenAt,
    ).length;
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

  const deleteNotification = useCallback((id) => {
    setDismissedNotificationIds((prev) =>
      prev.includes(id) ? prev : [...prev, id],
    );
    setSelectedNotificationIds((prev) => prev.filter((entry) => entry !== id));
  }, []);

  const deleteSelectedNotifications = useCallback(() => {
    if (selectedNotificationIds.length === 0) return;
    setDismissedNotificationIds((prev) => {
      const set = new Set(prev);
      selectedNotificationIds.forEach((id) => set.add(id));
      return Array.from(set);
    });
    setSelectedNotificationIds([]);
  }, [selectedNotificationIds]);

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
      await Promise.all([
        loadOrderHistory(true),
        fetchSupportTickets(),
        typeof refreshUser === "function" ? refreshUser() : Promise.resolve(),
      ]);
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
  ]);

  const notificationFilters = useMemo(
    () => [
      { key: "all", label: "All" },
      { key: "unread", label: "Unread" },
      { key: "order", label: "Orders" },
      { key: "support", label: "Support" },
      { key: "kyc", label: "KYC" },
    ],
    [],
  );

  const compactNotifications = useMemo(
    () => visibleNotifications.slice(0, 3),
    [visibleNotifications],
  );

  const onSearchSubmit = (event) => {
    event.preventDefault();
    const q = searchText.trim();
    if (!q) return;
    setIsSearchOpen(false);
    router.push(`/search?q=${encodeURIComponent(q)}`);
  };

  const handleSuggestionClick = (product) => {
    setIsSearchOpen(false);
    setSearchText("");
    router.push(`/products/${getProductSlug(product)}`);
  };

  const accountName = token ? user?.name || "My Account" : "Hello Alex";
  const accountInitial = accountName.trim().charAt(0).toUpperCase();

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
              <Link href="/" className="shrink-0">
                <Image
                  src="/Kure.png"
                  width={170}
                  height={18}
                  alt="Scaleten"
                  className="h-auto w-30 md:w-38"
                />
              </Link>

              <div className="relative hidden md:block" ref={categoriesRef}>
                <button
                  type="button"
                  onClick={() => setIsCategoriesOpen((prev) => !prev)}
                  aria-expanded={isCategoriesOpen}
                  aria-label="Open categories"
                  className="inline-flex items-center gap-1 rounded-md border border-[#c9d7e7] bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-700"
                >
                  Categories
                  <ChevronDown
                    className={`h-3 w-3 transition-transform ${isCategoriesOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {isCategoriesOpen && (
                  <div className="absolute left-0 top-[calc(100%+8px)] z-50 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_22px_42px_rgba(15,23,42,0.16)]">
                    <div className="border-b border-slate-100 px-4 py-3">
                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-sky-700">
                        All Categories
                      </p>
                    </div>

                    <div className="max-h-80 overflow-y-auto p-2">
                      {categoriesLoading ? (
                        <p className="px-2 py-3 text-sm text-slate-500">
                          Loading categories...
                        </p>
                      ) : headerCategories.length > 0 ? (
                        headerCategories.map((category) => (
                          <Link
                            key={category._id}
                            href={`/categories/${getCategorySlug(category)}`}
                            onClick={() => setIsCategoriesOpen(false)}
                            className="block rounded-xl px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-sky-50 hover:text-sky-700"
                          >
                            {category.name}
                          </Link>
                        ))
                      ) : (
                        <p className="px-2 py-3 text-sm text-slate-500">
                          No categories found.
                        </p>
                      )}
                    </div>

                    <div className="border-t border-slate-100 p-2">
                      <Link
                        href="/categories"
                        onClick={() => setIsCategoriesOpen(false)}
                        className="block rounded-xl bg-sky-50 px-3 py-2 text-center text-sm font-semibold text-sky-700 transition-colors hover:bg-sky-100"
                      >
                        View all categories
                      </Link>
                    </div>
                  </div>
                )}
              </div>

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

                {isSearchOpen && searchText.trim() ? (
                  <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_22px_42px_rgba(15,23,42,0.16)]">
                    <div className="max-h-84 overflow-y-auto p-2">
                      {searchLoading ? (
                        <p className="px-2 py-3 text-sm text-slate-500">
                          Finding suggestions...
                        </p>
                      ) : searchSuggestions.length > 0 ? (
                        searchSuggestions.map((product) => (
                          <button
                            key={product._id}
                            type="button"
                            onClick={() => handleSuggestionClick(product)}
                            className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-sky-50"
                          >
                            <span className="truncate text-sm font-medium text-slate-700">
                              {product.name}
                            </span>
                            <span className="ml-3 shrink-0 text-xs text-slate-400">
                              {product.unit || "Product"}
                            </span>
                          </button>
                        ))
                      ) : (
                        <p className="px-2 py-3 text-sm text-slate-500">
                          No suggestions found.
                        </p>
                      )}
                    </div>

                    <div className="border-t border-slate-100 p-2">
                      <button
                        type="button"
                        onClick={() => {
                          const q = searchText.trim();
                          if (!q) return;
                          setIsSearchOpen(false);
                          router.push(`/search?q=${encodeURIComponent(q)}`);
                        }}
                        className="block w-full rounded-xl bg-sky-50 px-3 py-2 text-center text-sm font-semibold text-sky-700 transition-colors hover:bg-sky-100"
                      >
                        Search for "{searchText.trim()}"
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-white md:gap-2">
              <div className="relative hidden md:block" ref={notificationRef}>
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
                  <div className="absolute right-0 top-full z-50 mt-3 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl">
                    <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          All notifications
                        </p>
                        <p className="text-xs text-gray-500">
                          Orders and support updates
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={markNotificationsRead}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Mark all read
                      </button>
                    </div>

                    <div className="max-h-80 space-y-2 overflow-y-auto p-3">
                      {!token ? (
                        <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-4 text-center">
                          <p className="text-sm font-medium text-gray-700">
                            Login to view notifications.
                          </p>
                          <Link
                            href="/login"
                            onClick={() => setIsNotificationsOpen(false)}
                            className="mt-3 inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
                          >
                            Login
                          </Link>
                        </div>
                      ) : notificationsLoading ? (
                        <div className="space-y-2">
                          {[0, 1, 2].map((item) => (
                            <div
                              key={item}
                              className="animate-pulse rounded-2xl border border-gray-100 bg-gray-50 p-4"
                            >
                              <div className="h-4 w-48 rounded bg-gray-200" />
                              <div className="mt-2 h-3 w-64 rounded bg-gray-200" />
                            </div>
                          ))}
                        </div>
                      ) : notificationsError ? (
                        <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">
                          {notificationsError}
                        </div>
                      ) : notifications.length === 0 ? (
                        <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4 text-center text-sm text-gray-500">
                          No notifications yet.
                        </div>
                      ) : (
                        notifications.slice(0, 4).map((item) => {
                          const isUnread =
                            item.createdAt > notificationLastSeenAt;
                          const iconClass = isUnread
                            ? "text-sky-600"
                            : "text-slate-400";
                          const Icon =
                            item.icon === "support"
                              ? MessageCircle
                              : item.icon === "kyc"
                                ? ShieldCheck
                                : Package;

                          return (
                            <Link
                              key={item.id}
                              href={item.href}
                              onClick={() => {
                                markSingleNotificationRead(item.createdAt);
                                setIsNotificationsOpen(false);
                              }}
                              className={`block rounded-xl border p-3 shadow-sm transition-colors ${
                                isUnread
                                  ? "border-sky-200 bg-sky-50/40 hover:bg-sky-50"
                                  : "border-gray-100 bg-white hover:bg-gray-50"
                              }`}
                            >
                              <div className="flex items-start gap-2.5">
                                <div
                                  className={`mt-0.5 rounded-lg bg-slate-100 p-2 ${iconClass}`}
                                >
                                  <Icon className="h-4 w-4" />
                                </div>

                                {item.thumb ? (
                                  <Image
                                    src={item.thumb}
                                    alt="Notification"
                                    width={48}
                                    height={48}
                                    unoptimized
                                    className="h-12 w-12 rounded-lg border border-gray-100 object-cover"
                                  />
                                ) : null}

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-2">
                                    <p className="truncate text-sm font-semibold text-gray-900">
                                      {item.title}
                                    </p>
                                    <span
                                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${item.badgeClass}`}
                                    >
                                      {item.badgeText || "Order"}
                                    </span>
                                  </div>
                                  <p className="mt-1 truncate text-xs text-gray-700">
                                    {item.message}
                                  </p>
                                  {item.detail ? (
                                    <p className="mt-1 text-[11px] text-gray-500">
                                      {item.detail}
                                    </p>
                                  ) : null}
                                  <p className="mt-1.5 text-[11px] text-gray-500">
                                    {formatDateStable(item.createdAt)}
                                  </p>
                                </div>
                              </div>
                            </Link>
                          );
                        })
                      )}
                    </div>

                    <div className="border-t border-gray-100 p-3">
                      <Link
                        href="/notifications"
                        onClick={() => setIsNotificationsOpen(false)}
                        className="block rounded-xl bg-sky-50 px-3 py-2 text-center text-sm font-semibold text-sky-700 transition-colors hover:bg-sky-100"
                      >
                        Explore more notifications
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              <div className="relative" ref={historyRef}>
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
                  <div className="absolute right-0 top-full z-50 mt-3 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-3xl border border-gray-100 bg-white shadow-2xl">
                    <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          Order history
                        </p>
                        <p className="text-xs text-gray-500">
                          Recent delivery updates
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsOrderHistoryOpen(false)}
                        className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                        aria-label="Close order history"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="max-h-88 space-y-3 overflow-y-auto p-3">
                      {!token ? (
                        <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-4 text-center">
                          <p className="text-sm font-medium text-gray-700">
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
                              className="block rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition-colors hover:border-teal-200 hover:bg-teal-50/40"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-gray-900">
                                    Order #{formatOrderNumber(order._id)}
                                  </p>
                                  <p className="mt-1 text-xs text-gray-500">
                                    {firstItemNames || "Ordered product"}
                                  </p>
                                </div>
                                <span
                                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${getOrderStatusClasses(status)}`}
                                >
                                  {getOrderProgressLabel(status)}
                                </span>
                              </div>
                              <p className="mt-2 text-xs text-gray-500">
                                {formatDateStable(order.createdAt)}
                                {extraCount > 0 ? ` +${extraCount} more` : ""}
                              </p>
                            </Link>
                          );
                        })
                      )}
                    </div>

                    <div className="border-t border-gray-100 bg-gray-50 p-3">
                      <Link
                        href="/ordered-products"
                        onClick={() => setIsOrderHistoryOpen(false)}
                        className="flex items-center justify-between rounded-2xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
                      >
                        <span>View ordered products</span>
                        <span aria-hidden="true">&gt;</span>
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              <Link
                href="/wishlist"
                className="relative p-1.5 text-white/90 transition-colors hover:text-white"
                aria-label="Wishlist"
              >
                <Heart className="h-4.5 w-4.5" />
                {wishlistCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 h-4 min-w-4 rounded-full bg-rose-500 px-1 text-center text-[10px] font-semibold leading-4 text-white">
                    {wishlistCount}
                  </span>
                )}
              </Link>

              <Link
                href={token ? "/profile" : "/login"}
                className="relative inline-flex items-center gap-1.5 rounded-full px-1.5 py-0.5 text-[12px] font-semibold text-slate-100 transition-colors hover:text-white"
              >
                <span className="hidden md:inline">{accountName}</span>
                <span className="hidden h-6 w-6 items-center justify-center rounded-full bg-[#f0f5fb] text-[11px] font-bold text-[#234e82] md:inline-flex">
                  {accountInitial || "A"}
                </span>
                <ChevronDown className="hidden h-3 w-3 md:inline" />
                {!token && (
                  <span className="absolute -right-2 -top-1 h-2.5 w-2.5 rounded-full bg-rose-500" />
                )}
              </Link>

              <Link
                href="/cart"
                className="relative inline-flex items-center gap-1.5 p-1.5 text-[12px] font-semibold text-white transition-colors hover:text-sky-100"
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
            <Link
              href="/categories"
              className="inline-flex h-9 items-center rounded-md bg-white px-3 text-xs font-semibold text-slate-700"
            >
              Categories
            </Link>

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

              {isSearchOpen && searchText.trim() ? (
                <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_22px_42px_rgba(15,23,42,0.16)]">
                  <div className="max-h-72 overflow-y-auto p-2">
                    {searchLoading ? (
                      <p className="px-2 py-3 text-sm text-slate-500">
                        Finding suggestions...
                      </p>
                    ) : searchSuggestions.length > 0 ? (
                      searchSuggestions.map((product) => (
                        <button
                          key={product._id}
                          type="button"
                          onClick={() => handleSuggestionClick(product)}
                          className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-sky-50"
                        >
                          <span className="truncate text-sm font-medium text-slate-700">
                            {product.name}
                          </span>
                          <span className="ml-3 shrink-0 text-xs text-slate-400">
                            {product.unit || "Product"}
                          </span>
                        </button>
                      ))
                    ) : (
                      <p className="px-2 py-3 text-sm text-slate-500">
                        No suggestions found.
                      </p>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
