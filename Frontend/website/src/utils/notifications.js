import {
  formatOrderNumber,
  getOrderProgressLabel,
  getOrderStatusClasses,
  normalizeOrderStatus,
} from "@/utils/orders";
import { getProductSlug } from "@/utils/product";

export const NOTIFICATION_FILTERS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "order", label: "Orders" },
  { key: "payment", label: "Payments" },
  { key: "shipping", label: "Shipping" },
  { key: "refund", label: "Refunds" },
  { key: "review", label: "Reviews" },
  { key: "cart", label: "Cart" },
  { key: "wishlist", label: "Wishlist" },
  { key: "offer", label: "Offers" },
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
  if (item?.icon === "payment") return "payment";
  if (item?.icon === "shipping") return "shipping";
  if (item?.icon === "refund") return "refund";
  if (item?.icon === "review") return "review";
  if (item?.icon === "cart") return "cart";
  if (item?.icon === "wishlist") return "wishlist";
  if (item?.icon === "offer") return "offer";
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

function getOrderUpdatedAt(order) {
  return new Date(order?.updatedAt || order?.createdAt || 0).getTime();
}

function getRefundTimestamp(order) {
  return new Date(
    order?.refundGatewayUpdatedAt ||
      order?.refundCreditedAt ||
      order?.refundTime ||
      order?.refundAt ||
      order?.refundRequestedAt ||
      order?.updatedAt ||
      order?.createdAt ||
      0,
  ).getTime();
}

function normalizeNotificationIdPart(value) {
  const text = String(value ?? "").trim();
  if (!text || text === "[object Object]") return "unknown";
  return text;
}

function getOrderProductName(order) {
  if (!order) return "";
  
  // 1. Check in items array (most likely place)
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length > 0) {
    const first = items[0];
    const name = first?.productName || 
                 first?.product?.productName || 
                 first?.product?.name || 
                 first?.name ||
                 "";
    if (name.trim()) return name.trim();
  }

  // 2. Check in cartItems array (fallback)
  const cartItems = Array.isArray(order.cartItems) ? order.cartItems : [];
  if (cartItems.length > 0) {
    const first = cartItems[0];
    const name = first?.productName || 
                 first?.product?.productName || 
                 first?.product?.name || 
                 first?.productId?.productName ||
                 first?.productId?.name ||
                 first?.name ||
                 "";
    if (name.trim()) return name.trim();
  }

  // 3. Last resort - check if there's a direct product link
  const directName = order?.productName || order?.product?.productName || "";
  return directName.trim();
}

function getPaymentNotification(order, base) {
  const method = String(
    order?.paymentMethod || order?.paymentMode || "",
  ).toUpperCase();
  const status = String(order?.paymentStatus || "").toLowerCase();
  const isOnline = method === "ONLINE" || method === "PREPAID";
  const hasPaymentRef = Boolean(
    order?.razorpayPaymentId || order?.razorpayOrderId,
  );

  if (
    !isOnline &&
    !hasPaymentRef &&
    !["paid", "refunded", "refund_pending"].includes(status)
  ) {
    return null;
  }

  const isPaid = status === "paid";
  const isRefunded = status === "refunded";
  const isRefundPending = status === "refund_pending";
  const productName = getOrderProductName(order);
  const titlePrefix = productName ? `${productName} - ` : "";

  return {
    ...base,
    id: `payment:${order?._id}:${status || "pending"}`,
    type: "payment",
    title: `${titlePrefix}Payment for order #${formatOrderNumber(order?._id)}`,
    message: isRefunded
      ? "Payment refunded"
      : isRefundPending
        ? "Refund initiated for this payment"
        : isPaid
          ? "Payment confirmed"
          : "Payment pending",
    detail: isOnline ? "Online payment update" : "Payment update",
    createdAt: getOrderUpdatedAt(order),
    badgeClass: isPaid
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : isRefunded || isRefundPending
        ? "border-rose-200 bg-rose-50 text-rose-700"
        : "border-amber-200 bg-amber-50 text-amber-700",
    badgeText: isPaid
      ? "PAID"
      : isRefunded
        ? "REFUNDED"
        : isRefundPending
          ? "REFUND"
          : "PAYMENT",
    icon: "payment",
  };
}

function getShippingNotification(order, base, status) {
  const rawShipmentStatus = String(
    order?.shipmentStatus ||
      order?.shiprocketStatus ||
      order?.deliveryStatus ||
      "",
  ).toUpperCase();
  const isOutForDelivery =
    rawShipmentStatus.includes("OUT_FOR_DELIVERY") ||
    rawShipmentStatus.includes("OUT FOR DELIVERY");
  const hasTracking = Boolean(
    order?.trackingUrl || order?.shiprocketAwb || order?.awbCode,
  );

  if (
    !hasTracking &&
    !["CONFIRMED", "DISPATCHED", "DELIVERED"].includes(status) &&
    !isOutForDelivery
  ) {
    return null;
  }

  const message = isOutForDelivery
    ? "Out for delivery"
    : status === "DELIVERED"
      ? "Delivered"
      : status === "DISPATCHED"
        ? "Order shipped"
        : "Preparing shipment";

  const productName = getOrderProductName(order);
  const titlePrefix = productName ? `${productName} - ` : "";

  return {
    ...base,
    id: `shipping:${order?._id}:${isOutForDelivery ? "OUT_FOR_DELIVERY" : status}`,
    type: "shipping",
    title: `${titlePrefix}Shipping update #${formatOrderNumber(order?._id)}`,
    message,
    detail: order?.shiprocketAwb
      ? `AWB ${order.shiprocketAwb}`
      : "Delivery status update",
    createdAt: getOrderUpdatedAt(order),
    badgeClass:
      status === "DELIVERED"
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : "border-indigo-200 bg-indigo-50 text-indigo-700",
    badgeText: isOutForDelivery
      ? "OUT"
      : status === "DISPATCHED"
        ? "SHIPPED"
        : status,
    icon: "shipping",
  };
}

function getRefundNotification(order, base) {
  const refundStatus = String(order?.refundStatus || "none").toLowerCase();
  const paymentStatus = String(order?.paymentStatus || "").toLowerCase();
  const hasRefund =
    refundStatus !== "none" ||
    paymentStatus === "refund_pending" ||
    paymentStatus === "refunded" ||
    Boolean(order?.refundId || order?.razorpayRefundId);

  if (!hasRefund) return null;

  const isCompleted =
    refundStatus === "completed" || paymentStatus === "refunded";
  const isFailed = refundStatus === "failed";
  const amount = Number(order?.refundAmount || order?.refundGatewayAmount || 0);
  const expectedEnd = order?.refundExpectedCreditEndDate
    ? `Expected by ${formatNotificationDate(order.refundExpectedCreditEndDate)}`
    : "";

  const productName = getOrderProductName(order);
  const titlePrefix = productName ? `${productName} - ` : "";

  return {
    ...base,
    id: `refund:${order?._id}:${refundStatus || paymentStatus}`,
    type: "refund",
    title: `${titlePrefix}Refund update #${formatOrderNumber(order?._id)}`,
    message: isCompleted
      ? "Refund completed"
      : isFailed
        ? "Refund failed"
        : "Refund is processing",
    detail:
      order?.refundFailureReason ||
      expectedEnd ||
      (amount > 0 ? `Amount Rs.${amount.toFixed(0)}` : "Refund status update"),
    createdAt: getRefundTimestamp(order),
    badgeClass: isCompleted
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : isFailed
        ? "border-rose-200 bg-rose-50 text-rose-700"
        : "border-amber-200 bg-amber-50 text-amber-700",
    badgeText: isCompleted ? "REFUNDED" : isFailed ? "FAILED" : "REFUND",
    icon: "refund",
  };
}

function getReviewNotification(order, base, status) {
  if (status !== "DELIVERED") return null;

  const productName = getOrderProductName(order);
  const titlePrefix = productName ? `${productName} - ` : "";

  return {
    ...base,
    id: `review:${order?._id}`,
    type: "review",
    title: `${titlePrefix}Review order #${formatOrderNumber(order?._id)}`,
    message: "Tell us how your delivery went",
    detail: "Your feedback helps improve future orders.",
    createdAt: getOrderUpdatedAt(order),
    badgeClass: "border-violet-200 bg-violet-50 text-violet-700",
    badgeText: "REVIEW",
    icon: "review",
    href: "/ordered-products",
  };
}

function buildOrderNotifications(orders, limit) {
  return (Array.isArray(orders) ? orders : [])
    .slice(0, limit)
    .flatMap((order) => {
      const createdAt = new Date(order?.createdAt || 0).getTime();
      const status = normalizeOrderStatus(order?.status);
      const itemCount = getOrderItemCount(order);
      const total = Number(order?.totalAmt ?? order?.totalAmount ?? 0);
      const productName = getOrderProductName(order);
      const titlePrefix = productName ? `${productName} - ` : "";

      const base = {
        href: "/ordered-products",
        thumb: getOrderThumb(order),
      };

      const orderNotification = {
        ...base,
        id: `order:${order?._id}`,
        type: "order",
        title: `${titlePrefix}Order #${formatOrderNumber(order?._id)}`,
        message:
          status === "CONFIRMED"
            ? "Order confirmed"
            : status === "CANCELLED"
              ? "Order cancelled"
              : getOrderProgressLabel(status),
        detail: `${itemCount || 0} item${itemCount === 1 ? "" : "s"} - Rs.${total.toFixed(0)}`,
        createdAt,
        badgeClass: getOrderStatusClasses(status),
        badgeText: "Order",
        icon: "order",
      };

      return [
        orderNotification,
        getPaymentNotification(order, base),
        getShippingNotification(order, base, status),
        getRefundNotification(order, base),
        getReviewNotification(order, base, status),
      ].filter(Boolean);
    });
}

function buildSupportNotifications(tickets, limit) {
  return (Array.isArray(tickets) ? tickets : [])
    .slice(0, limit)
    .map((ticket) => {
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
  if (!["APPROVED", "REJECTED", "PENDING", "BLANK"].includes(kycStatus)) {
    return null;
  }

  const kycHistory = Array.isArray(user?.kycHistory) ? user.kycHistory : [];
  const latestEntry =
    kycHistory
      .filter(
        (entry) => String(entry?.status || "").toUpperCase() === kycStatus,
      )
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
    title:
      kycStatus === "APPROVED"
        ? "KYC Approved"
        : kycStatus === "REJECTED"
          ? "KYC Rejected"
          : kycStatus === "PENDING"
            ? "KYC under review"
            : "Complete KYC",
    message:
      kycStatus === "APPROVED"
        ? "Your verification is complete. You can place orders now."
        : kycStatus === "PENDING"
          ? "Your documents are being verified."
          : kycStatus === "BLANK"
            ? "Submit your documents to unlock checkout."
            : rejectionReason
              ? `Reason: ${rejectionReason}`
              : "Please update documents and resubmit KYC.",
    detail: "KYC account update",
    createdAt,
    href: "/kyc",
    badgeClass:
      kycStatus === "APPROVED"
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : kycStatus === "PENDING"
          ? "border-amber-200 bg-amber-50 text-amber-700"
          : kycStatus === "BLANK"
            ? "border-sky-200 bg-sky-50 text-sky-700"
            : "border-rose-200 bg-rose-50 text-rose-700",
    status: kycStatus,
    badgeText: kycStatus,
    icon: "kyc",
    thumb: "",
  };
}

function buildCartNotification(cartItems, cartUpdatedAt) {
  const items = Array.isArray(cartItems) ? cartItems : [];
  if (items.length === 0) return null;

  const units = items.reduce((sum, item) => sum + Number(item?.qty || 0), 0);
  const total = items.reduce(
    (sum, item) => sum + Number(item?.price || 0) * Number(item?.qty || 0),
    0,
  );
  const createdAt = new Date(cartUpdatedAt || 0).getTime();

  return {
    id: "cart:reminder",
    type: "cart",
    title: "Items waiting in your cart",
    message: `${items.length} product${items.length === 1 ? "" : "s"} ready for checkout`,
    detail: `${units || items.length} unit${units === 1 ? "" : "s"} - Rs.${total.toFixed(0)}`,
    createdAt,
    href: "/cart",
    badgeClass: "border-sky-200 bg-sky-50 text-sky-700",
    badgeText: "CART",
    icon: "cart",
    thumb: items[0]?.image || "",
  };
}

function buildWishlistNotifications(wishlistItems, wishlistProducts, limit) {
  const productMap = new Map(
    (Array.isArray(wishlistProducts) ? wishlistProducts : [])
      .filter((item) => item?._id)
      .map((item) => [String(item._id), item]),
  );

  return (Array.isArray(wishlistItems) ? wishlistItems : [])
    .slice(0, limit)
    .map((item) => {
      const product = productMap.get(String(item?._id)) || item;
      const stockQuantity = Number(
        product?.stockQuantity ?? item?.stockQuantity ?? 0,
      );
      if (!(stockQuantity > 0)) return null;

      return {
        id: `wishlist:stock:${item?._id}`,
        type: "wishlist",
        title: `${product?.name || item?.name || "Wishlist item"} is back in stock`,
        message: "A saved item is available again.",
        detail:
          stockQuantity <= 20 ? `Only ${stockQuantity} left` : "Ready to order",
        createdAt: new Date(
          product?.updatedAt || item?.updatedAt || 1,
        ).getTime(),
        href: `/products/${getProductSlug(product || item)}`,
        badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
        badgeText: "STOCK",
        icon: "wishlist",
        thumb: product?.image || item?.image || "",
      };
    })
    .filter(Boolean);
}

function buildOfferNotifications(banners, limit) {
  return (Array.isArray(banners) ? banners : [])
    .slice(0, limit)
    .map((banner, index) => ({
      id: `offer:${normalizeNotificationIdPart(
        banner?._id ||
          banner?.id ||
          banner?.slug ||
          banner?.name ||
          banner?.title,
      )}:${index}`,
      type: "offer",
      title: banner?.title || banner?.name || "Offer available",
      message: banner?.subtitle || "Explore the latest deal.",
      detail: banner?.ctaText || "Shop now",
      createdAt: new Date(
        banner?.updatedAt || banner?.createdAt || 0,
      ).getTime(),
      href: banner?.redirectUrl || "/products",
      badgeClass: "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700",
      badgeText: "OFFER",
      icon: "offer",
      thumb: banner?.image || "",
    }));
}

export function buildNotifications({
  orders,
  supportTickets,
  user,
  cartItems,
  cartUpdatedAt,
  wishlistItems,
  wishlistProducts,
  banners,
  limit = 20,
}) {
  const kycNotification = buildKycNotification(user);
  const cartNotification = buildCartNotification(cartItems, cartUpdatedAt);
  return [
    ...buildOrderNotifications(orders, limit),
    ...(cartNotification ? [cartNotification] : []),
    ...buildWishlistNotifications(wishlistItems, wishlistProducts, limit),
    ...buildOfferNotifications(banners, limit),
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
