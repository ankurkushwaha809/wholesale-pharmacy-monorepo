"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import Image from "next/image";
import {
  BadgePercent,
  Bell,
  CheckSquare,
  CreditCard,
  Heart,
  MessageCircle,
  Package,
  RotateCcw,
  ShieldCheck,
  ShoppingCart,
  Square,
  Star,
  Trash2,
  Truck,
} from "lucide-react";
import { useAppContext } from "@/context/context";
import * as api from "@/api";
import {
  NOTIFICATION_FILTERS,
  buildNotifications,
  countUnreadNotifications,
  filterNotifications,
  formatNotificationDate,
  getNotificationIconType,
} from "@/utils/notifications";
import { normalizeProduct } from "@/utils/product";

const NOTIFICATIONS_CACHE_TTL_MS = 30 * 1000;

export default function NotificationsPage() {
  const {
    user,
    token,
    cartItems,
    cartUpdatedAt,
    wishlistItems,
    supportTickets,
    fetchSupportTickets,
    refreshUser,
    getProductById,
    getMarketingBanners,
    notificationLastSeenAt,
    dismissedNotificationIds,
    markNotificationsSeen,
    dismissNotification,
    dismissNotifications,
  } = useAppContext();
  const cacheRef = useRef({ token: null, fetchedAt: 0, orders: [] });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [orders, setOrders] = useState([]);
  const [banners, setBanners] = useState([]);
  const [wishlistProductDetails, setWishlistProductDetails] = useState([]);
  const [filter, setFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);

  const loadNotifications = useCallback(async () => {
    if (!token) return;

    const now = Date.now();
    const cached = cacheRef.current;
    const hasFreshCache =
      cached.token === token &&
      now - Number(cached.fetchedAt || 0) < NOTIFICATIONS_CACHE_TTL_MS;
    if (hasFreshCache) {
      setOrders(Array.isArray(cached.orders) ? cached.orders : []);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const wishlistLoaders = (
        Array.isArray(wishlistItems) ? wishlistItems : []
      )
        .slice(0, 12)
        .map((item) =>
          getProductById(item._id)
            .then((product) => normalizeProduct(product?.data || product))
            .catch(() => null),
        );
      const [orderResponse, , , bannersResponse, wishlistProducts] =
        await Promise.all([
          api.getMyOrders({ limit: 20, skip: 0 }),
          fetchSupportTickets(),
          typeof refreshUser === "function" ? refreshUser() : Promise.resolve(),
          typeof getMarketingBanners === "function"
            ? getMarketingBanners().catch(() => null)
            : Promise.resolve(null),
          Promise.all(wishlistLoaders),
        ]);

      const list = Array.isArray(orderResponse)
        ? orderResponse
        : Array.isArray(orderResponse?.orders)
          ? orderResponse.orders
          : [];
      const bannerList = Array.isArray(bannersResponse?.data)
        ? bannersResponse.data
        : Array.isArray(bannersResponse)
          ? bannersResponse
          : [];
      setOrders(list);
      setBanners(bannerList);
      setWishlistProductDetails(wishlistProducts.filter(Boolean));
      cacheRef.current = {
        token,
        fetchedAt: Date.now(),
        orders: list,
      };
    } catch {
      setError("Unable to load notifications right now.");
      setOrders([]);
      setBanners([]);
      setWishlistProductDetails([]);
    } finally {
      setLoading(false);
    }
  }, [
    token,
    fetchSupportTickets,
    refreshUser,
    getMarketingBanners,
    getProductById,
    wishlistItems,
  ]);

  useEffect(() => {
    if (token) return;
    cacheRef.current = { token: null, fetchedAt: 0, orders: [] };
    setSelectedIds([]);
  }, [token]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const notifications = useMemo(
    () =>
      buildNotifications({
        orders,
        supportTickets,
        user,
        cartItems,
        cartUpdatedAt,
        wishlistItems,
        wishlistProducts: wishlistProductDetails,
        banners,
        limit: 40,
      }),
    [
      orders,
      supportTickets,
      user,
      cartItems,
      cartUpdatedAt,
      wishlistItems,
      wishlistProductDetails,
      banners,
    ],
  );

  const visibleNotifications = useMemo(
    () =>
      filterNotifications({
        notifications,
        dismissedIds: dismissedNotificationIds,
        filter,
        lastSeenAt: notificationLastSeenAt,
      }),
    [notifications, dismissedNotificationIds, filter, notificationLastSeenAt],
  );

  const dateFilteredNotifications = useMemo(() => {
    if (!dateFrom && !dateTo) return visibleNotifications;

    const startOfRange = dateFrom
      ? new Date(`${dateFrom}T00:00:00`).getTime()
      : Number.NEGATIVE_INFINITY;
    const endOfRange = dateTo
      ? new Date(`${dateTo}T23:59:59.999`).getTime()
      : Number.POSITIVE_INFINITY;

    if (
      (dateFrom && !Number.isFinite(startOfRange)) ||
      (dateTo && !Number.isFinite(endOfRange))
    ) {
      return visibleNotifications;
    }

    return visibleNotifications.filter(
      (item) => item.createdAt >= startOfRange && item.createdAt <= endOfRange,
    );
  }, [visibleNotifications, dateFrom, dateTo]);

  const unreadCount = useMemo(() => {
    return countUnreadNotifications({
      notifications,
      dismissedIds: dismissedNotificationIds,
      lastSeenAt: notificationLastSeenAt,
    });
  }, [notifications, dismissedNotificationIds, notificationLastSeenAt]);

  const totalCount = useMemo(() => {
    return Array.isArray(dateFilteredNotifications)
      ? dateFilteredNotifications.length
      : 0;
  }, [dateFilteredNotifications]);

  const markAllRead = useCallback(() => {
    markNotificationsSeen(Date.now());
  }, [markNotificationsSeen]);

  const markSingleRead = useCallback(
    (createdAt) => {
      markNotificationsSeen(Number(createdAt || 0));
    },
    [markNotificationsSeen],
  );

  const deleteOne = useCallback(
    (id) => {
      dismissNotification(id);
      setSelectedIds((prev) => prev.filter((entry) => entry !== id));
    },
    [dismissNotification],
  );

  const toggleSelect = useCallback((id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id],
    );
  }, []);

  const toggleSelectAll = useCallback(() => {
    const visibleIds = dateFilteredNotifications.map((item) => item.id);
    if (visibleIds.length === 0) return;
    const allSelected = visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
      return;
    }
    setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  }, [dateFilteredNotifications, selectedIds]);

  const deleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    dismissNotifications(selectedIds);
    setSelectedIds([]);
  }, [dismissNotifications, selectedIds]);

  const headerDate = useMemo(
    () =>
      new Date().toLocaleDateString("en-IN", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    [],
  );

  return (
    <main className="min-h-screen bg-slate-50">
      <section className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-2.5 border-b border-gray-100 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                Notifications
              </h1>
              <p className="text-xs text-slate-500">
                Orders, payments, shipping, offers, and support updates
              </p>
              <p className="mt-1 text-xs font-medium text-slate-400">
                {headerDate}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                Total Notifications : {totalCount}
              </span>
              <span className="inline-flex items-center rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                <Bell className="mr-1 h-3 w-3" />
                {unreadCount} unread
              </span>
              <button
                type="button"
                onClick={markAllRead}
                disabled={!token || unreadCount === 0}
                className="rounded-lg border border-slate-200 px-3 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300"
              >
                Mark all read
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 border-b border-gray-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex flex-wrap items-center gap-1.5">
              {NOTIFICATION_FILTERS.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => {
                    setFilter(entry.key);
                    setDateFrom("");
                    setDateTo("");
                    setSelectedIds([]);
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    filter === entry.key
                      ? "bg-sky-100 text-sky-700"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {entry.label}
                </button>
              ))}
              <div className="flex flex-wrap items-center gap-2 rounded-full border border-gray-200 bg-white px-2 py-1">
                <span className="text-[11px] font-semibold text-slate-500">
                  From - To
                </span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDateFrom(e.target.value);
                    setSelectedIds([]);
                  }}
                  max={dateTo || undefined}
                  className="h-6 rounded-md border border-gray-200 bg-slate-50 px-2 text-[11px] text-slate-700 outline-none focus:border-sky-300"
                />
                <span className="text-[11px] font-semibold text-slate-400">
                  to
                </span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDateTo(e.target.value);
                    setSelectedIds([]);
                  }}
                  min={dateFrom || undefined}
                  className="h-6 rounded-md border border-gray-200 bg-slate-50 px-2 text-[11px] text-slate-700 outline-none focus:border-sky-300"
                />
                {dateFrom || dateTo ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom("");
                      setDateTo("");
                    }}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-700"
                  >
                    Clear
                  </button>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleSelectAll}
                disabled={dateFilteredNotifications.length === 0}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:text-slate-300"
                title="Select visible notifications"
              >
                {dateFilteredNotifications.length > 0 &&
                dateFilteredNotifications.every((item) =>
                  selectedIds.includes(item.id),
                ) ? (
                  <CheckSquare className="h-3.5 w-3.5" />
                ) : (
                  <Square className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                disabled={selectedIds.length === 0}
                className="rounded-md p-1 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:text-gray-300"
                title="Delete selected"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-2.5 p-4 sm:p-5">
            {!token ? (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-4 text-center">
                <p className="text-xs font-medium text-gray-700">
                  Login to view your notifications.
                </p>
                <Link
                  href="/login"
                  className="mt-2.5 inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
                >
                  Login
                </Link>
              </div>
            ) : loading ? (
              <div className="space-y-3">
                {[0, 1, 2, 3].map((entry) => (
                  <div
                    key={entry}
                    className="animate-pulse rounded-2xl border border-gray-100 bg-gray-50 p-3.5"
                  >
                    <div className="h-3.5 w-40 rounded bg-gray-200" />
                    <div className="mt-2 h-2.5 w-56 rounded bg-gray-200" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-rose-100 bg-rose-50 p-3.5 text-xs text-rose-700">
                {error}
              </div>
            ) : dateFilteredNotifications.length === 0 ? (
              <div className="rounded-2xl border border-gray-100 bg-gray-50 p-3.5 text-center text-xs text-gray-500">
                {notifications.length === 0
                  ? "No notifications yet."
                  : dateFrom || dateTo
                    ? `No notifications found from ${dateFrom || "start"} to ${dateTo || "end"}.`
                    : "No notifications match this filter."}
              </div>
            ) : (
              dateFilteredNotifications.map((item) => {
                const isUnread = item.createdAt > notificationLastSeenAt;
                const isSelected = selectedIds.includes(item.id);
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
                    className={`rounded-xl border p-3 shadow-sm transition ${
                      isUnread
                        ? "border-sky-200 bg-sky-50/40"
                        : "border-gray-100 bg-white"
                    } ${isSelected ? "ring-2 ring-sky-300" : ""}`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleSelect(item.id)}
                        className="mt-0.5 text-slate-500 hover:text-sky-700"
                        title="Select notification"
                      >
                        {isSelected ? (
                          <CheckSquare className="h-3.5 w-3.5" />
                        ) : (
                          <Square className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <div
                        className={`mt-0.5 rounded-lg bg-slate-100 p-1.5 ${isUnread ? "text-sky-600" : "text-slate-400"}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>

                      {item.thumb ? (
                        <Image
                          src={item.thumb}
                          alt="Notification"
                          width={40}
                          height={40}
                          unoptimized
                          className="h-10 w-10 rounded-lg border border-gray-100 object-cover"
                        />
                      ) : null}

                      <Link
                        href={item.href}
                        onClick={() => markSingleRead(item.createdAt)}
                        className="min-w-0 flex-1"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-[13px] font-semibold text-slate-900">
                            {item.title}
                          </p>
                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${item.badgeClass}`}
                          >
                            {item.badgeText || "Order"}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-700">
                          {item.message}
                        </p>
                        {item.detail ? (
                          <p className="mt-0.5 text-[10px] text-slate-500">
                            {item.detail}
                          </p>
                        ) : null}
                        <p className="mt-1 text-[10px] text-slate-500">
                          {formatNotificationDate(item.createdAt)}
                        </p>
                      </Link>

                      <button
                        type="button"
                        onClick={() => deleteOne(item.id)}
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
        </div>
      </section>
    </main>
  );
}
