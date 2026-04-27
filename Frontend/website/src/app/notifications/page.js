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
  Bell,
  CheckSquare,
  MessageCircle,
  Package,
  ShieldCheck,
  Square,
  Trash2,
} from "lucide-react";
import { useAppContext } from "@/context/context";
import * as api from "@/api";
import {
  formatOrderNumber,
  getOrderProgressLabel,
  getOrderStatusClasses,
  normalizeOrderStatus,
} from "@/utils/orders";

const NOTIFICATIONS_CACHE_TTL_MS = 30 * 1000;
const DISMISSED_IDS_STORAGE_PREFIX = "lucent.website.notificationDismissedIds:";

const formatDate = (dateLike) => {
  if (!dateLike) return "Recent";
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) return "Recent";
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
  const firstItem = Array.isArray(order?.cartItems) ? order.cartItems[0] : null;
  const candidates = [
    firstItem?.image,
    firstItem?.productId?.image,
    firstItem?.productId?.images?.[0],
    firstItem?.product?.image,
    firstItem?.product?.images?.[0],
  ];

  for (const candidate of candidates) {
    const value = String(candidate || "").trim();
    if (value) return value;
  }

  return "";
};

export default function NotificationsPage() {
  const {
    user,
    token,
    supportTickets,
    fetchSupportTickets,
    refreshUser,
    notificationLastSeenAt,
    markNotificationsSeen,
  } = useAppContext();
  const cacheRef = useRef({ token: null, fetchedAt: 0, orders: [] });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState("all");
  const [dismissedIds, setDismissedIds] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);

  const dismissedStorageKey = user?._id
    ? `${DISMISSED_IDS_STORAGE_PREFIX}${user._id}`
    : null;

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!dismissedStorageKey) {
      setDismissedIds([]);
      return;
    }

    const rawValue = localStorage.getItem(dismissedStorageKey);
    if (!rawValue) {
      setDismissedIds([]);
      return;
    }

    try {
      const parsed = JSON.parse(rawValue);
      setDismissedIds(Array.isArray(parsed) ? parsed.filter(Boolean) : []);
    } catch {
      setDismissedIds([]);
    }
  }, [dismissedStorageKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!dismissedStorageKey) return;

    if (dismissedIds.length > 0) {
      localStorage.setItem(dismissedStorageKey, JSON.stringify(dismissedIds));
      return;
    }

    localStorage.removeItem(dismissedStorageKey);
  }, [dismissedIds, dismissedStorageKey]);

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
      const [orderResponse] = await Promise.all([
        api.getMyOrders({ limit: 20, skip: 0 }),
        fetchSupportTickets(),
        typeof refreshUser === "function" ? refreshUser() : Promise.resolve(),
      ]);

      const list = Array.isArray(orderResponse)
        ? orderResponse
        : Array.isArray(orderResponse?.orders)
          ? orderResponse.orders
          : [];
      setOrders(list);
      cacheRef.current = {
        token,
        fetchedAt: Date.now(),
        orders: list,
      };
    } catch {
      setError("Unable to load notifications right now.");
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [token, fetchSupportTickets, refreshUser]);

  useEffect(() => {
    if (token) return;
    cacheRef.current = { token: null, fetchedAt: 0, orders: [] };
    setDismissedIds([]);
  }, [token]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const notifications = useMemo(() => {
    const orderItems = (Array.isArray(orders) ? orders : [])
      .slice(0, 20)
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

    const supportItems = (Array.isArray(supportTickets) ? supportTickets : [])
      .slice(0, 20)
      .map((ticket) => {
        const updatedAt = new Date(
          ticket?.lastMessageAt || ticket?.updatedAt || ticket?.createdAt || 0,
        ).getTime();
        const status = String(ticket?.status || "OPEN").toUpperCase();
        return {
          id: `support:${ticket?._id}`,
          type: "support",
          title: `Ticket #${ticket?.ticketNo || "Support"}`,
          message: ticket?.subject || "Support ticket update",
          detail: "Customer support update",
          createdAt: updatedAt,
          href: "/support",
          badgeClass:
            status === "RESOLVED" || status === "CLOSED"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-amber-200 bg-amber-50 text-amber-700",
          badgeText: status,
          icon: "support",
          thumb: "",
        };
      });

    const kycStatus = String(user?.kyc || "").toUpperCase();
    const kycItems =
      kycStatus === "APPROVED" || kycStatus === "REJECTED"
        ? [
            {
              id: `kyc:${kycStatus}`,
              type: "kyc",
              title: kycStatus === "APPROVED" ? "KYC Approved" : "KYC Rejected",
              message:
                kycStatus === "APPROVED"
                  ? "Your verification is complete. You can place orders now."
                  : "Please update documents and resubmit KYC.",
              detail: "KYC account update",
              createdAt: new Date(
                user?.updatedAt || user?.createdAt || 0,
              ).getTime(),
              href: "/kyc",
              badgeClass:
                kycStatus === "APPROVED"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-rose-200 bg-rose-50 text-rose-700",
              badgeText: kycStatus,
              icon: "kyc",
              thumb: "",
            },
          ]
        : [];

    return [...orderItems, ...supportItems, ...kycItems]
      .filter((item) => Number.isFinite(item.createdAt) && item.createdAt > 0)
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [orders, supportTickets, user]);

  const visibleNotifications = useMemo(() => {
    const dismissedSet = new Set(dismissedIds);
    const base = notifications.filter((item) => !dismissedSet.has(item.id));

    if (filter === "all") return base;
    if (filter === "unread")
      return base.filter((item) => item.createdAt > notificationLastSeenAt);
    return base.filter((item) => item.type === filter);
  }, [notifications, dismissedIds, filter, notificationLastSeenAt]);

  const unreadCount = useMemo(() => {
    const dismissedSet = new Set(dismissedIds);
    return notifications.filter(
      (item) =>
        !dismissedSet.has(item.id) && item.createdAt > notificationLastSeenAt,
    ).length;
  }, [notifications, dismissedIds, notificationLastSeenAt]);

  const markAllRead = useCallback(() => {
    markNotificationsSeen(Date.now());
  }, [markNotificationsSeen]);

  const markSingleRead = useCallback(
    (createdAt) => {
      markNotificationsSeen(Number(createdAt || 0));
    },
    [markNotificationsSeen],
  );

  const deleteOne = useCallback((id) => {
    setDismissedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setSelectedIds((prev) => prev.filter((entry) => entry !== id));
  }, []);

  const toggleSelect = useCallback((id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id],
    );
  }, []);

  const toggleSelectAll = useCallback(() => {
    const visibleIds = visibleNotifications.map((item) => item.id);
    if (visibleIds.length === 0) return;
    const allSelected = visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
      return;
    }
    setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  }, [visibleNotifications, selectedIds]);

  const deleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    setDismissedIds((prev) => Array.from(new Set([...prev, ...selectedIds])));
    setSelectedIds([]);
  }, [selectedIds]);

  const filters = [
    { key: "all", label: "All" },
    { key: "unread", label: "Unread" },
    { key: "order", label: "Orders" },
    { key: "support", label: "Support" },
    { key: "kyc", label: "KYC" },
  ];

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
      <section className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-gray-100 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-gray-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Notifications
              </h1>
              <p className="text-sm text-slate-500">
                Orders and support updates
              </p>
              <p className="mt-1 text-xs font-medium text-slate-400">
                {headerDate}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-sky-100 px-2.5 py-1 text-xs font-semibold text-sky-700">
                <Bell className="mr-1 h-3.5 w-3.5" />
                {unreadCount} unread
              </span>
              <button
                type="button"
                onClick={markAllRead}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Mark all read
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-b border-gray-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              {filters.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => setFilter(entry.key)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    filter === entry.key
                      ? "bg-sky-100 text-sky-700"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {entry.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleSelectAll}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                title="Select visible notifications"
              >
                {visibleNotifications.length > 0 &&
                visibleNotifications.every((item) =>
                  selectedIds.includes(item.id),
                ) ? (
                  <CheckSquare className="h-4 w-4" />
                ) : (
                  <Square className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                disabled={selectedIds.length === 0}
                className="rounded-md p-1.5 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:text-gray-300"
                title="Delete selected"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="space-y-3 p-4 sm:p-6">
            {!token ? (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-5 text-center">
                <p className="text-sm font-medium text-gray-700">
                  Login to view your notifications.
                </p>
                <Link
                  href="/login"
                  className="mt-3 inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800"
                >
                  Login
                </Link>
              </div>
            ) : loading ? (
              <div className="space-y-3">
                {[0, 1, 2, 3].map((entry) => (
                  <div
                    key={entry}
                    className="animate-pulse rounded-2xl border border-gray-100 bg-gray-50 p-4"
                  >
                    <div className="h-4 w-44 rounded bg-gray-200" />
                    <div className="mt-2 h-3 w-64 rounded bg-gray-200" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">
                {error}
              </div>
            ) : visibleNotifications.length === 0 ? (
              <div className="rounded-2xl border border-gray-100 bg-gray-50 p-4 text-center text-sm text-gray-500">
                No notifications yet.
              </div>
            ) : (
              visibleNotifications.map((item) => {
                const isUnread = item.createdAt > notificationLastSeenAt;
                const isSelected = selectedIds.includes(item.id);
                const Icon =
                  item.icon === "support"
                    ? MessageCircle
                    : item.icon === "kyc"
                      ? ShieldCheck
                      : Package;

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 shadow-sm transition ${
                      isUnread
                        ? "border-sky-200 bg-sky-50/40"
                        : "border-gray-100 bg-white"
                    } ${isSelected ? "ring-2 ring-sky-300" : ""}`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleSelect(item.id)}
                        className="mt-1 text-slate-500 hover:text-sky-700"
                        title="Select notification"
                      >
                        {isSelected ? (
                          <CheckSquare className="h-4 w-4" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>

                      <div
                        className={`mt-0.5 rounded-lg bg-slate-100 p-2 ${isUnread ? "text-sky-600" : "text-slate-400"}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>

                      {item.thumb ? (
                        <Image
                          src={item.thumb}
                          alt="Notification"
                          width={56}
                          height={56}
                          unoptimized
                          className="h-14 w-14 rounded-lg border border-gray-100 object-cover"
                        />
                      ) : null}

                      <Link
                        href={item.href}
                        onClick={() => markSingleRead(item.createdAt)}
                        className="min-w-0 flex-1"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="truncate text-xl font-semibold text-slate-900 sm:text-base">
                            {item.title}
                          </p>
                          <span
                            className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold ${item.badgeClass}`}
                          >
                            {item.badgeText || "Order"}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-slate-700">
                          {item.message}
                        </p>
                        {item.detail ? (
                          <p className="mt-1 text-xs text-slate-500">
                            {item.detail}
                          </p>
                        ) : null}
                        <p className="mt-1.5 text-xs text-slate-500">
                          {formatDate(item.createdAt)}
                        </p>
                      </Link>

                      <button
                        type="button"
                        onClick={() => deleteOne(item.id)}
                        className="mt-1 rounded-md p-1 text-rose-600 hover:bg-rose-50"
                        title="Delete notification"
                      >
                        <Trash2 className="h-4 w-4" />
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
