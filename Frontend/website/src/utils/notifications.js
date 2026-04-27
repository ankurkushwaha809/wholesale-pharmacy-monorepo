import {
  formatOrderNumber,
  getOrderProgressLabel,
  getOrderStatusClasses,
  normalizeOrderStatus,
} from "@/utils/orders";

export const NOTIFICATION_FILTERS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "order", label: "Orders" },
  { key: "support", label: "Support" },
  { key: "kyc", label: "KYC" },
];

export function formatNotificationDate(dateLike) {
  if (!dateLike) return "Recent";
  const date = new Date(dateLike);
  if (Number.isNaN(date.getTime())) return "Recent";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function getNotificationIconType(item) {
  if (item?.icon === "support") return "support";
  if (item?.icon === "kyc") return "kyc";
  return "order";
}

function getOrderThumb(order) {
  const firstCartItem = Array.isArray(order?.cartItems)
    ? order.cartItems[0]
    : null;
  const firstItem = Array.isArray(order?.items) ? order.items[0] : null;
  const candidates = [
    firstCartItem?.image,
    firstCartItem?.productId?.image,
    firstCartItem?.productId?.images?.[0],
    firstCartItem?.product?.image,
    firstCartItem?.product?.images?.[0],
    firstItem?.image,
    firstItem?.productId?.image,
    firstItem?.product?.image,
  ];

  for (const candidate of candidates) {
    const value = String(candidate || "").trim();
    if (value) return value;
  }

  return "";
}

function getOrderItemCount(order) {
  const cartItems = Array.isArray(order?.cartItems) ? order.cartItems : [];
  const items = Array.isArray(order?.items) ? order.items : [];
  const source = cartItems.length > 0 ? cartItems : items;
  return source.reduce((sum, entry) => sum + Number(entry?.quantity || 1), 0);
}

function buildOrderNotifications(orders, limit) {
  return (Array.isArray(orders) ? orders : []).slice(0, limit).map((order) => {
    const createdAt = new Date(order?.createdAt || 0).getTime();
    const status = normalizeOrderStatus(order?.status);
    const itemCount = getOrderItemCount(order);
    const total = Number(order?.totalAmt ?? order?.totalAmount ?? 0);

    return {
      id: `order:${order?._id}`,
      type: "order",
      title: `Order #${formatOrderNumber(order?._id)}`,
      message: getOrderProgressLabel(status),
      detail: `${itemCount || 0} item${itemCount === 1 ? "" : "s"} - Rs.${total.toFixed(0)}`,
      createdAt,
      href: "/ordered-products",
      badgeClass: getOrderStatusClasses(status),
      badgeText: "Order",
      icon: "order",
      thumb: getOrderThumb(order),
    };
  });
}

function buildSupportNotifications(tickets, limit) {
  return (Array.isArray(tickets) ? tickets : []).slice(0, limit).map((ticket) => {
    const createdAt = new Date(
      ticket?.lastMessageAt || ticket?.updatedAt || ticket?.createdAt || 0,
    ).getTime();
    const status = String(ticket?.status || "OPEN").toUpperCase();

    return {
      id: `support:${ticket?._id}`,
      type: "support",
      title: `Ticket #${ticket?.ticketNo || "Support"}`,
      message: ticket?.subject || "Support ticket update",
      detail: "Customer support update",
      createdAt,
      href: "/support",
      badgeClass:
        status === "RESOLVED" || status === "CLOSED"
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-amber-200 bg-amber-50 text-amber-700",
      status,
      badgeText: status,
      icon: "support",
      thumb: "",
    };
  });
}

function buildKycNotification(user) {
  const kycStatus = String(user?.kyc || "").toUpperCase();
  if (kycStatus !== "APPROVED" && kycStatus !== "REJECTED") return null;

  const kycHistory = Array.isArray(user?.kycHistory) ? user.kycHistory : [];
  const latestEntry =
    kycHistory
      .filter((entry) => String(entry?.status || "").toUpperCase() === kycStatus)
      .sort(
        (a, b) =>
          new Date(b?.changedAt || 0).getTime() -
          new Date(a?.changedAt || 0).getTime(),
      )[0] || null;
  const rejectionReason =
    latestEntry?.rejectionReason || user?.kycRejectionReason || "";
  const createdAt = new Date(
    latestEntry?.changedAt || user?.updatedAt || user?.createdAt || 0,
  ).getTime();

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
    detail: "KYC account update",
    createdAt,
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
}

export function buildNotifications({ orders, supportTickets, user, limit = 20 }) {
  const kycNotification = buildKycNotification(user);
  return [
    ...buildOrderNotifications(orders, limit),
    ...buildSupportNotifications(supportTickets, limit),
    ...(kycNotification ? [kycNotification] : []),
  ]
    .filter(
      (item) =>
        item.id &&
        !item.id.endsWith(":undefined") &&
        Number.isFinite(item.createdAt) &&
        item.createdAt > 0,
    )
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit);
}

export function filterNotifications({
  notifications,
  dismissedIds,
  filter,
  lastSeenAt,
}) {
  const dismissedSet = new Set(Array.isArray(dismissedIds) ? dismissedIds : []);
  const base = (Array.isArray(notifications) ? notifications : []).filter(
    (item) => !dismissedSet.has(item.id),
  );

  if (filter === "unread") {
    return base.filter((item) => item.createdAt > lastSeenAt);
  }
  if (filter && filter !== "all") {
    return base.filter((item) => item.type === filter);
  }
  return base;
}

export function countUnreadNotifications({
  notifications,
  dismissedIds,
  lastSeenAt,
}) {
  return filterNotifications({
    notifications,
    dismissedIds,
    filter: "all",
    lastSeenAt,
  }).filter((item) => item.createdAt > lastSeenAt).length;
}
