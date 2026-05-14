import express from "express";
import { protect } from "../middleware/protect.js";
import { authorizeRoles, requireKycApproved } from "../middleware/authorize.js";
import Order from "../model/Order.js";
import Wallet from "../model/Wallet.js";
import { getShiprocketWalletBalance } from "../services/shiprocket.service.js";
import { syncRazorpayRefundTracking } from "../utils/razorpayRefundTracking.js";
import {
  createPaymentOrder,
  generateOrderAwb,
  getPaymentStatus,
  handleRazorpayWebhook,
  processOrderRefund,
  retryShiprocketCancel,
  verifyPayment,
  updateOrderStatus,
  updateBulkOrderStatus,
  cancelOrderItem,
  getOrderShippingEstimate,
  getRazorpayPaymentDetails,
} from "../controllers/payment.controller.js";

const router = express.Router();

const toTrackingUrl = (awb, trackingUrl) => {
  if (!awb) return null;
  const safe = `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`;
  if (!trackingUrl) return safe;
  if (trackingUrl.includes("track.shiprocket.in")) return safe;
  if (trackingUrl.includes("shiprocket.in/shipment-tracking")) return safe;
  return trackingUrl;
};

const normalizeOrderStatus = (status) => {
  const normalized = String(status || "").toUpperCase();
  return normalized === "REFUNDED" ? "CANCELLED" : normalized;
};

const normalizeShiprocketCancelMeta = (status, error) => {
  const normalizedStatus = String(status || "not_required").toLowerCase();
  const message = String(error || "");
  const isNotFound = /\b404\b|not\s*found|does\s*not\s*exist|already\s*cancel/i.test(message);

  if (normalizedStatus === "failed" && isNotFound) {
    return {
      shiprocketCancelStatus: "success",
      shiprocketCancelError: null,
    };
  }

  return {
    shiprocketCancelStatus: normalizedStatus,
    shiprocketCancelError: error || null,
  };
};

router.get("/orders", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("user", "name email phone")
      .populate({ path: "items.product", populate: { path: "category", select: "name" } })
      .sort({ createdAt: -1 });

    await Promise.all(
      orders.map(async (order) => {
        const needsSync = Boolean(order?.razorpayRefundId || order?.refundId) &&
          ["pending", "processing", "failed"].includes(String(order?.refundStatus || "").toLowerCase());
        if (!needsSync) return null;
        return syncRazorpayRefundTracking(order).catch(() => null);
      })
    );

    const visibleOrders = orders.filter((o) => {
      const paymentMethod = String(o.paymentMethod || "").toUpperCase();
      const razorpayAmount = Number(o.razorpayAmount || 0);
      const paymentRef = String(o.razorpayPaymentId || "").trim();

      const isUnpaidOnlineCheckout =
        paymentMethod === "ONLINE" &&
        String(o.paymentStatus || "unpaid").toLowerCase() === "unpaid" &&
        razorpayAmount > 0 &&
        !paymentRef;

      return !isUnpaidOnlineCheckout;
    });

    const mapped = visibleOrders.map((o) => {
      const shiprocketCancel = normalizeShiprocketCancelMeta(
        o.shiprocketCancelStatus,
        o.shiprocketCancelError,
      );

      return {
        _id: o._id,
        orderDate: o.createdAt,
        totalAmt: o.payableAmount ?? o.totalAmount ?? 0,
        cartItems: (o.items || []).map((it) => {
          const isItemCancelled = Boolean(it.isCancelled || String(it.status || "").toUpperCase() === "CANCELLED");
          return {
            name: it.productName || it.product?.productName || "",
            quantity: it.quantity || 1,
            price: it.price || it.mrp || 0,
            weight: it.weight || 0.5,
            productId: it.product?._id || it.product || null,
            isCancelled: isItemCancelled,
            status: it.status || "PLACED",
            refundStatus: it.refundStatus || "none",
            refundAmount: Number(it.refundAmount || 0),
            paymentStatus: isItemCancelled ? "CANCELLED" : (o.paymentStatus || "unpaid"), // DERIVED
            productInfo: {
              subCategory: [
                {
                  name:
                    (typeof it.product?.category === "object" && it.product?.category?.name) ||
                    "General",
                },
              ],
              name: it.productName || it.product?.productName || "",
            },
          };
        }),
        user: o.user,
        status: normalizeOrderStatus(o.status),
        paymentStatus: o.paymentStatus || "unpaid",
        paymentMethod: o.paymentMethod,
        refundStatus: o.refundStatus || "none",
        refundAmount: Number(o.refundAmount || 0),
        refundFailureReason: o.refundFailureReason || o.refundError || null,
        refundId: o.refundId || o.razorpayRefundId || null,
        refundTime: o.refundAt || null,
        shiprocketShipmentId: o.shiprocketShipmentId || null,
        shiprocketAwb: o.shiprocketAwb || null,
        shiprocketLabelUrl: o.shiprocketLabelUrl || null,
        shiprocketCourierId: o.shiprocketCourierId || null,
        shiprocketCourierName: o.shiprocketCourierName || null,
        shiprocketCourierRate: Number.isFinite(Number(o.shiprocketCourierRate)) ? Number(o.shiprocketCourierRate) : null,
        shiprocketCourierRating: Number.isFinite(Number(o.shiprocketCourierRating)) ? Number(o.shiprocketCourierRating) : null,
        shiprocketChargeableWeight: Number.isFinite(Number(o.shiprocketChargeableWeight)) ? Number(o.shiprocketChargeableWeight) : null,
        shiprocketEstimatedDeliveryDays: Number.isFinite(Number(o.shiprocketEstimatedDeliveryDays)) ? Number(o.shiprocketEstimatedDeliveryDays) : null,
        shiprocketCancelStatus: shiprocketCancel.shiprocketCancelStatus,
        shiprocketCancelError: shiprocketCancel.shiprocketCancelError,
        shiprocketCancelAttempts: o.shiprocketCancelAttempts || 0,
        shiprocketCancelLastTriedAt: o.shiprocketCancelLastTriedAt || null,
        shiprocketBalanceWarning: o.shiprocketBalanceWarning || null,
        shiprocketMessage: o.shiprocketMessage || null,
        shiprocketBalanceBefore: Number.isFinite(Number(o.shiprocketBalanceBefore)) ? Number(o.shiprocketBalanceBefore) : null,
        shiprocketBalanceAfter: Number.isFinite(Number(o.shiprocketBalanceAfter)) ? Number(o.shiprocketBalanceAfter) : null,
        shiprocketChargeAmount: Number(o.shiprocketChargeAmount || 0),
        shiprocketChargeCurrency: o.shiprocketChargeCurrency || "INR",
        totalWeight: Number.isFinite(Number(o.totalWeight)) ? Number(o.totalWeight) : 0.5,
        trackingUrl: toTrackingUrl(o.shiprocketAwb, o.trackingUrl),
        refundRequestedAt: o.refundRequestedAt || null,
        refundGatewayStatus: o.refundGatewayStatus || null,
        refundGatewayAmount: Number(o.refundGatewayAmount || 0),
        refundGatewayUpdatedAt: o.refundGatewayUpdatedAt || null,
        refundCreditStatus: o.refundCreditStatus || "none",
        refundCreditedAt: o.refundCreditedAt || null,
        refundExpectedCreditStartDate: o.refundExpectedCreditStartDate || null,
        refundExpectedCreditEndDate: o.refundExpectedCreditEndDate || null,
        refundEstimatedCompletionDate: o.refundEstimatedCompletionDate || null,
        walletAmount: Number(o.walletAmount || 0),
        razorpayAmount: Number(o.razorpayAmount || 0),
        walletAmountRefunded: Number(o.walletAmountRefunded || 0),
        razorpayAmountRefunded: Number(o.razorpayAmountRefunded || 0),
        walletRefunded: Boolean(o.walletRefunded),
        paymentTimeline: o.paymentTimeline || [],
      };
    });

    res.json(mapped);
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch orders" });
  }
});

router.get("/orders/:orderId", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const { orderId } = req.params;

    const order = await Order.findById(orderId)
      .populate("user", "name email phone")
      .populate({ path: "items.product", populate: { path: "category", select: "name" } });

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    if (Boolean(order?.razorpayRefundId || order?.refundId) && ["pending", "processing", "failed"].includes(String(order?.refundStatus || "").toLowerCase())) {
      await syncRazorpayRefundTracking(order).catch(() => null);
      await order.populate("user", "name email phone");
    }

    const userWallet = await Wallet.findOne({ user: order.user?._id || order.user }).lean();
    const userWalletBalance = Number(userWallet?.balance || 0);

    const shiprocketCancel = normalizeShiprocketCancelMeta(
      order.shiprocketCancelStatus,
      order.shiprocketCancelError,
    );

    const mapped = {
      _id: order._id,
      status: normalizeOrderStatus(order.status),
      paymentStatus: order.paymentStatus || "unpaid",
      createdAt: order.createdAt,
      paymentMethod: order.paymentMethod || "COD",
      totalAmt: order.payableAmount ?? order.totalAmount ?? 0,
      refundStatus: order.refundStatus || "none",
      refundAmount: Number(order.refundAmount || 0),
      refundFailureReason: order.refundFailureReason || order.refundError || null,
      user: {
        name: order.user?.name || "",
        phone: order.user?.phone || "",
        email: order.user?.email || "",
      },
      address: order.shippingAddress || {
        name: order.user?.name || "",
        phone: order.shippingAddress?.phone || order.user?.phone || "",
        addressLine1: order.shippingAddress?.address || "",
        addressLine2: "",
        city: order.shippingAddress?.shopName || order.shippingAddress?.city || "",
        state: order.shippingAddress?.state || "",
        pincode: order.shippingAddress?.pincode || "",
      },
      cartItems: (order.items || []).map((it) => {
        const isItemCancelled = Boolean(it.isCancelled || String(it.status || "").toUpperCase() === "CANCELLED");
        return {
          name: it.productName || it.product?.productName || "",
          quantity: it.quantity || 1,
          price: it.price || it.mrp || 0,
          weight: it.weight || 0.5,
          productId: it.product?._id || it.product || null,
          isCancelled: isItemCancelled,
          status: it.status || "PLACED",
          refundStatus: it.refundStatus || "none",
          refundAmount: Number(it.refundAmount || 0),
          paymentStatus: isItemCancelled ? "CANCELLED" : (order.paymentStatus || "unpaid"), // DERIVED
        };
      }),
      shiprocketShipmentId: order.shiprocketShipmentId || null,
      shiprocketAwb: order.shiprocketAwb || null,
      shiprocketLabelUrl: order.shiprocketLabelUrl || null,
      shiprocketCourierId: order.shiprocketCourierId || null,
      shiprocketCourierName: order.shiprocketCourierName || null,
      shiprocketCourierRate: Number.isFinite(Number(order.shiprocketCourierRate)) ? Number(order.shiprocketCourierRate) : null,
      shiprocketCourierRating: Number.isFinite(Number(order.shiprocketCourierRating)) ? Number(order.shiprocketCourierRating) : null,
      shiprocketChargeableWeight: Number.isFinite(Number(order.shiprocketChargeableWeight)) ? Number(order.shiprocketChargeableWeight) : null,
      shiprocketEstimatedDeliveryDays: Number.isFinite(Number(order.shiprocketEstimatedDeliveryDays)) ? Number(order.shiprocketEstimatedDeliveryDays) : null,
      shiprocketCancelStatus: shiprocketCancel.shiprocketCancelStatus,
      shiprocketCancelError: shiprocketCancel.shiprocketCancelError,
      shiprocketCancelAttempts: order.shiprocketCancelAttempts || 0,
      shiprocketCancelLastTriedAt: order.shiprocketCancelLastTriedAt || null,
      shiprocketBalanceWarning: order.shiprocketBalanceWarning || null,
      shiprocketMessage: order.shiprocketMessage || null,
      shiprocketBalanceBefore: Number.isFinite(Number(order.shiprocketBalanceBefore)) ? Number(order.shiprocketBalanceBefore) : null,
      shiprocketBalanceAfter: Number.isFinite(Number(order.shiprocketBalanceAfter)) ? Number(order.shiprocketBalanceAfter) : null,
      shiprocketChargeAmount: Number(order.shiprocketChargeAmount || 0),
      shiprocketChargeCurrency: order.shiprocketChargeCurrency || "INR",
      refundRequestedAt: order.refundRequestedAt || null,
      refundGatewayStatus: order.refundGatewayStatus || null,
      refundGatewayAmount: Number(order.refundGatewayAmount || 0),
      refundGatewayUpdatedAt: order.refundGatewayUpdatedAt || null,
      refundCreditStatus: order.refundCreditStatus || "none",
      refundCreditedAt: order.refundCreditedAt || null,
      refundExpectedCreditStartDate: order.refundExpectedCreditStartDate || null,
      refundExpectedCreditEndDate: order.refundExpectedCreditEndDate || null,
      refundEstimatedCompletionDate: order.refundEstimatedCompletionDate || null,
      refundId: order.refundId || order.razorpayRefundId || null,
      refundTime: order.refundAt || null,
      totalWeight: Number.isFinite(Number(order.totalWeight)) ? Number(order.totalWeight) : 0.5,
      trackingUrl: toTrackingUrl(order.shiprocketAwb, order.trackingUrl),
      walletAmount: Number(order.walletAmount || 0),
      razorpayAmount: Number(order.razorpayAmount || 0),
      walletAmountRefunded: Number(order.walletAmountRefunded || 0),
      razorpayAmountRefunded: Number(order.razorpayAmountRefunded || 0),
      walletRefunded: Boolean(order.walletRefunded),
      userWalletBalance: userWalletBalance,
      paymentTimeline: order.paymentTimeline || [],
    };

    res.json({ data: mapped });
  } catch (err) {
    res.status(500).json({ message: "Failed to fetch order" });
  }
});

const shiprocketWalletBalanceHandler = async (req, res) => {
  try {
    const result = await getShiprocketWalletBalance();
    const balance = Number(result?.balance || 0);
    const currency = String(result?.currency || "INR").toUpperCase();
    const isLowBalance = balance < 100;

    return res.json({
      balance,
      currency,
      isLowBalance,
      threshold: 100,
      balanceLabel: balance.toFixed(2),
      message: isLowBalance
        ? "Please recharge your ShipRocket wallet. The minimum required balance is Rs 100"
        : "Wallet balance is healthy",
    });
  } catch (err) {
    const message =
      err?.shiprocket?.message ||
      err?.response?.data?.message ||
      err?.message ||
      "Failed to fetch Shiprocket wallet balance";

    return res.status(400).json({
      message,
      balance: null,
      currency: "INR",
      isLowBalance: null,
      threshold: 100,
      balanceLabel: "Unavailable",
    });
  }
};

router.get("/shiprocket/wallet-balance", protect, authorizeRoles("admin"), shiprocketWalletBalanceHandler);
router.get("/shiprocket/balance", protect, authorizeRoles("admin"), shiprocketWalletBalanceHandler);
router.get("/shiprocket/wallet", protect, authorizeRoles("admin"), shiprocketWalletBalanceHandler);
router.get("/wallet-balance", protect, authorizeRoles("admin"), shiprocketWalletBalanceHandler);

router.put("/update-status", protect, authorizeRoles("admin"), updateOrderStatus);
router.put("/bulk-status", protect, authorizeRoles("admin"), updateBulkOrderStatus);
router.post("/orders/:orderId/items/:productId/cancel", protect, authorizeRoles("admin"), cancelOrderItem);
router.post("/orders/:orderId/shiprocket/generate-awb", protect, authorizeRoles("admin"), generateOrderAwb);
router.post("/orders/:orderId/process-refund", protect, authorizeRoles("admin"), processOrderRefund);
router.post("/orders/:orderId/retry-shiprocket-cancel", protect, authorizeRoles("admin"), retryShiprocketCancel);
router.get("/orders/:orderId/razorpay-details", protect, authorizeRoles("admin"), getRazorpayPaymentDetails);
router.post("/orders/:orderId/unlock", protect, authorizeRoles("admin"), async (req, res) => {
    try {
        const { orderId } = req.params;
        await Order.findByIdAndUpdate(orderId, { $set: { refundInProgress: false } });
        res.json({ message: "Order unlocked successfully" });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});
router.get("/shipping-estimate/:orderId", protect, authorizeRoles("admin"), getOrderShippingEstimate);

router.post("/webhook", handleRazorpayWebhook);
router.post("/create-order", protect, requireKycApproved, createPaymentOrder);
router.post("/verify-payment", protect, requireKycApproved, verifyPayment);
router.get("/status/:razorpayOrderId", protect, requireKycApproved, getPaymentStatus);

export default router;
