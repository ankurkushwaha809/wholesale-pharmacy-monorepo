import { getImageUrl, normalizeId } from "./product";

function normalizeImageCandidate(value: any): string {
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

export type FlattenedOrderProduct = {
  id: string;
  orderId: string;
  orderNumber: string;
  orderDate: string | null;
  status: string;
  statusLabel: string;
  deliveryLabel: string;
  progressLabel: string;
  isDelivered: boolean;
  productId: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpayBank?: string | null;
  razorpayVpa?: string | null;
  walletAmount?: number;
  productName: string;
  productImage: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  paymentMethod: string;
  shiprocketShipmentId: string | null;
  shiprocketAwb: string | null;
  trackingUrl: string | null;
  refundStatus: string;
  paymentStatus: string;
  daysRemainingForRefund: number;
  refundDeadline: string | null;
  refundWindowActive: boolean;
  refundRequestedAt: string | null;
  refundGatewayStatus: string | null;
  refundGatewayAmount?: number;
  refundGatewayUpdatedAt?: string | null;
  refundEstimatedCompletionDate: string | null;
  refundFailureReason: string | null;
  refundId?: string | null;
  refundTime?: string | null;
  refundCreditedAt?: string | null;
  refundCreditStatus?: string | null;
  razorpayAmount: number;
};

const ORDER_STATUS_META: Record<string, { label: string; tone: string }> = {
  PLACED: { label: "Placed", tone: "blue" },
  PENDING: { label: "Payment Pending", tone: "amber" },
  CONFIRMED: { label: "Confirmed", tone: "teal" },
  DISPATCHED: { label: "Delivering", tone: "indigo" },
  DELIVERED: { label: "Delivered", tone: "emerald" },
  CANCELLED: { label: "Cancelled", tone: "rose" },
  REFUNDED: { label: "Refunded", tone: "rose" },
};

export function normalizeOrderStatus(status: string) {
  const normalized = String(status || "PLACED").toUpperCase();
  return normalized;
}

export function flattenOrderedProducts(orders: any[]): FlattenedOrderProduct[] {
  if (!Array.isArray(orders)) return [];

  return orders.flatMap((order) => {
    const items = Array.isArray(order?.items)
      ? order.items
      : Array.isArray(order?.cartItems)
        ? order.cartItems
        : [];
    const rawStatus = normalizeOrderStatus(order?.status);
    const paymentMethod = order?.paymentMethod || "COD";
    const paymentStatus = order?.paymentStatus || "unpaid";
    
    // Logic: If status is PLACED but it's an online payment that is still unpaid, 
    // it means the payment was likely cancelled or failed. Hide it completely.
    const isUnpaidOnline = paymentMethod !== "COD" && paymentStatus === "unpaid";
    if (rawStatus === "PLACED" && isUnpaidOnline) return [];
    
    const status = rawStatus; // No longer turning into PENDING, just hiding it.
    
    const statusMeta = ORDER_STATUS_META[status] || ORDER_STATUS_META.PLACED;

    return items.map((item: any, index: number) => {
      const productId = normalizeId(typeof item?.product === "object" ? item?.product?._id : item?.product || "");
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

      return {
        id: `${normalizeId(order?._id) || "order"}-${productId || index}`,
        orderId: normalizeId(order?._id),
        orderNumber: String(order?._id || "").slice(-8).toUpperCase(),
        orderDate: order?.createdAt || null,
        status,
        statusLabel: statusMeta.label,
        deliveryLabel: status === "DELIVERED" ? "Delivered" : "Not delivered",
        progressLabel: status === "DELIVERED" ? "Delivered" : status === "DISPATCHED" ? "Delivering" : "Order placed",
        isDelivered: status === "DELIVERED",
        productId,
        razorpayOrderId: order?.razorpayOrderId,
        razorpayPaymentId: order?.razorpayPaymentId,
        razorpayBank: order?.razorpayBank || null,
        razorpayVpa: order?.razorpayVpa || null,
        walletAmount: order?.walletAmount || 0,
        productName,
        productImage,
        quantity: Number(item?.quantity || 1),
        unitPrice: Number(item?.price || 0),
        lineTotal: Number(item?.lineTotal !== undefined && item?.lineTotal !== null ? item.lineTotal : (Number(item?.price || 0) * Number(item?.quantity || 1))),
        paymentMethod: order?.paymentMethod || "COD",
        shiprocketShipmentId: order?.shiprocketShipmentId || null,
        shiprocketAwb: order?.shiprocketAwb || null,
        trackingUrl: order?.trackingUrl || null,
        refundStatus: order?.refundStatus || "none",
        paymentStatus: order?.paymentStatus || "unpaid",
        daysRemainingForRefund: order?.daysRemainingForRefund || 0,
        refundDeadline: order?.refundDeadline || null,
        refundWindowActive: order?.refundWindowActive || false,
        refundRequestedAt: order?.refundRequestedAt || null,
        refundGatewayStatus: order?.refundGatewayStatus || null,
        refundGatewayAmount: Number(order?.refundGatewayAmount || 0),
        refundGatewayUpdatedAt: order?.refundGatewayUpdatedAt || null,
        refundEstimatedCompletionDate: order?.refundEstimatedCompletionDate || null,
        refundFailureReason: order?.refundFailureReason || null,
        refundId: order?.refundId || null,
        refundTime: order?.refundTime || order?.refundAt || null,
        refundCreditedAt: order?.refundCreditedAt || null,
        refundCreditStatus: order?.refundCreditStatus || null,
        walletAmount: Number(order?.walletAmount || 0),
        razorpayAmount: Number(order?.razorpayAmount || 0),
      } as FlattenedOrderProduct;
    });
  });
}
