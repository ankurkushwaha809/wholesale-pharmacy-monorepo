import { getImageUrl } from "./product";

function normalizeImageCandidate(value) {
  if (!value) return "";

  if (typeof value === "string") return value;

  if (Array.isArray(value)) {
    for (const entry of value) {
      const resolved = normalizeImageCandidate(entry);
      if (resolved) return resolved;
    }
    return "";
  }

  if (typeof value === "object") {
    if (typeof value.url === "string" && value.url.trim()) return value.url;
    if (typeof value.secure_url === "string" && value.secure_url.trim()) return value.secure_url;
    if (typeof value.path === "string" && value.path.trim()) return value.path;
  }

  return "";
}

const ORDER_STATUS_META = {
  PLACED: { label: "Placed", tone: "blue" },
  CONFIRMED: { label: "Confirmed", tone: "teal" },
  DISPATCHED: { label: "Shipped", tone: "indigo" },
  DELIVERED: { label: "Delivered", tone: "emerald" },
  CANCELLED: { label: "Cancelled", tone: "rose" },
  RETURNED: { label: "Returned", tone: "amber" },
  REFUNDED: { label: "Refunded", tone: "rose" },
};

export const ORDER_STATUS_SEQUENCE = ["PLACED", "CONFIRMED", "DISPATCHED", "DELIVERED", "CANCELLED", "RETURNED", "REFUNDED"];

export function normalizeOrderStatus(status) {
  const normalized = String(status || "PLACED").toUpperCase();
  return normalized === "PENDING" ? "PLACED" : normalized;
}

export function formatOrderNumber(orderId) {
  const value = String(orderId || "").slice(-8).toUpperCase();
  return value || "--------";
}

export function getOrderStatusMeta(status) {
  const normalized = normalizeOrderStatus(status);
  return ORDER_STATUS_META[normalized] || ORDER_STATUS_META.PLACED;
}

export function isOrderDelivered(status) {
  return normalizeOrderStatus(status) === "DELIVERED";
}

export function getOrderDeliveryLabel(status) {
  return isOrderDelivered(status) ? "Delivered" : "Not delivered";
}

export function getOrderProgressLabel(status) {
  const normalized = normalizeOrderStatus(status);
  if (normalized === "REFUNDED") return "Refunded";
  if (normalized === "RETURNED") return "Returned (RTO)";
  if (normalized === "CANCELLED") return "Cancelled";
  if (normalized === "DELIVERED") return "Delivered";
  if (normalized === "DISPATCHED") return "Shipped";
  if (normalized === "CONFIRMED") return "Order Confirmed";
  return "Order placed";
}

export function getOrderStatusClasses(status) {
  const tone = getOrderStatusMeta(status).tone;
  const variants = {
    amber: "bg-amber-100 text-amber-800 border-amber-200",
    blue: "bg-blue-100 text-blue-800 border-blue-200",
    teal: "bg-teal-100 text-teal-800 border-teal-200",
    indigo: "bg-indigo-100 text-indigo-800 border-indigo-200",
    emerald: "bg-emerald-100 text-emerald-800 border-emerald-200",
    rose: "bg-rose-100 text-rose-800 border-rose-200",
  };

  return variants[tone] || variants.blue;
}

export function flattenOrderedProducts(orders) {
  if (!Array.isArray(orders)) return [];

  return orders.flatMap((order) => {
    // Combine items and cartItems, ensuring we don't lose data and handle duplicates
    const granularItems = Array.isArray(order?.items) ? order.items : [];
    const legacyItems = Array.isArray(order?.cartItems) ? order.cartItems : [];
    
    // Create a map by product ID to merge them properly
    const itemMap = new Map();
    
    // Process legacy items first
    legacyItems.forEach(item => {
        const id = String(item.product?._id || item.product || item._id);
        itemMap.set(id, { ...item });
    });
    
    // Overwrite/merge with granular items (source of truth for status)
    granularItems.forEach(item => {
        const id = String(item.product?._id || item.product || item._id);
        const existing = itemMap.get(id) || {};
        itemMap.set(id, { ...existing, ...item });
    });
    
    const items = Array.from(itemMap.values());
    const rawStatus = normalizeOrderStatus(order?.status);
    const paymentMethod = order?.paymentMethod || "COD";
    const paymentStatus = order?.paymentStatus || "unpaid";

    // Discard truly abandoned online orders: PLACED + unpaid + no payment captured at all
    // (i.e., user opened checkout but never completed payment)
    const isUnpaidOnline = paymentMethod !== "COD" && paymentStatus === "unpaid";
    const hasNoPaymentCaptured =
        !order?.razorpayPaymentId &&
        Number(order?.walletAmount || 0) === 0 &&
        Number(order?.razorpayAmount || 0) === 0;
    if (rawStatus === "PLACED" && isUnpaidOnline && hasNoPaymentCaptured) return [];

    const status = rawStatus;
    const statusMeta = getOrderStatusMeta(status);

    return items.map((item, index) => {
      const productId = typeof item?.product === "object" ? item?.product?._id : item?.product || null;
      const productName = item?.productName || item?.product?.productName || item?.product?.name || "Ordered product";
      const rawProductImage =
        normalizeImageCandidate(item?.image) ||
        normalizeImageCandidate(item?.productImage) ||
        normalizeImageCandidate(item?.thumbnail) ||
        normalizeImageCandidate(item?.product?.productImages) ||
        normalizeImageCandidate(item?.product?.images) ||
        normalizeImageCandidate(item?.product?.image) ||
        normalizeImageCandidate(item?.product?.thumbnail) ||
        "";
      const productImage = rawProductImage ? getImageUrl(rawProductImage) : "";
      const quantity = Number(item?.quantity || 1);
      const unitPrice = Number(item?.price || 0);
      const lineTotal = Number(item?.lineTotal ?? unitPrice * quantity ?? 0);

      return {
        id: `${order?._id || "order"}-${productId || index}`,
        orderId: order?._id || "",
        orderNumber: formatOrderNumber(order?._id),
        orderDate: order?.createdAt || null,
        status,
        statusLabel: statusMeta.label,
        statusTone: statusMeta.tone,
        deliveryLabel: getOrderDeliveryLabel(status),
        progressLabel: getOrderProgressLabel(status),
        isDelivered: isOrderDelivered(status),
        productId,
        productName,
        productImage,
        quantity,
        unitPrice,
        lineTotal,
        isCancelled: Boolean(item?.isCancelled),
        status: item?.status ? normalizeOrderStatus(item.status) : status,
        paymentMethod: order?.paymentMethod || "COD",
        shiprocketShipmentId: order?.shiprocketShipmentId || null,
        shiprocketAwb: order?.shiprocketAwb || null,
        trackingUrl: order?.trackingUrl || null,
        // Refund timeline fields
        refundId: item?.refundId || order?.refundId || null,
        refundTime: item?.refundTime || order?.refundTime || order?.refundAt || null,
        refundStatus: item?.refundStatus || order?.refundStatus || "none",
        paymentStatus: order?.paymentStatus || "unpaid",
        daysRemainingForRefund: order?.daysRemainingForRefund || 0,
        refundDeadline: order?.refundDeadline || null,
        refundWindowActive: order?.refundWindowActive || false,
        refundRequestedAt: item?.refundRequestedAt || order?.refundRequestedAt || null,
        refundGatewayStatus: item?.refundGatewayStatus || order?.refundGatewayStatus || null,
        refundGatewayAmount: Number(item?.refundAmount || order?.refundGatewayAmount || 0),
        refundGatewayUpdatedAt: item?.refundTime || order?.refundGatewayUpdatedAt || null,
        refundCreditStatus: item?.refundCreditStatus || order?.refundCreditStatus || "none",
        refundExpectedCreditStartDate: order?.refundExpectedCreditStartDate || null,
        refundExpectedCreditEndDate: order?.refundExpectedCreditEndDate || null,
        refundEstimatedCompletionDate: order?.refundEstimatedCompletionDate || null,
        refundFailureReason: order?.refundFailureReason || null,
        walletAmount: Number(order?.walletAmount || 0),
        razorpayAmount: Number(order?.razorpayAmount || 0),
        refundDeduction: Number(order?.refundDeduction || 0),
        refundDeductionReason: order?.refundDeductionReason || "",
        totalAmount: Number(order?.totalAmount || 0),
        payableAmount: Number(order?.payableAmount || 0),
      };
    });
  });
}