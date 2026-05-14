/** 
 * VERSION: 1.0.4 - FORCED_REDEPLOY_WITH_BANK_FIRST_LOGIC
 */
import mongoose from "mongoose";
import crypto from "crypto";
import Razorpay from "razorpay";
import Cart from "../model/Cart.js";
import Order from "../model/Order.js";
import Product from "../model/Product.js";
import User from "../model/User.js";
import Wallet from "../model/Wallet.js";
import Config from "../model/Config.js";
import {
  createShiprocketOrder,
  generateAWB,
  generateLabel,
  generateManifest,
  schedulePickup,
  getShiprocketWalletBalance,
  getShiprocketCourierSelection,
  getShiprocketServiceability,
  cancelShiprocketOrders,
  cancelShiprocketAwb,
  getShiprocketOrderDetails,
  isShiprocketStatusRefundable,
} from "../services/shiprocket.service.js";
import { calculateLinePricing } from "../utils/pricing.js";
import { getValidatedRazorpayConfig } from "../utils/razorpayConfig.js";
import {
  calculateEstimatedRefundCompletionDate,
  calculateExpectedRefundCreditWindow,
  syncRazorpayRefundTracking,
} from "../utils/razorpayRefundTracking.js";
import {
  createRefundWithProduction,
  processWebhookEventWithProduction,
} from "../services/refundService.production.js";
import {
  ORDER_STATUS_ALLOWED,
  canTransitionOrderStatus,
  normalizeOrderStatus,
} from "../utils/orderStatusFlow.js";

const MIN_CHECKOUT_AMOUNT_KEY = "minimumCheckoutAmount";
const FALLBACK_ITEM_WEIGHT_KG = 0.5;
const REFUND_PROCESSING_MIN_DAYS = 3;
const REFUND_PROCESSING_MAX_DAYS = 5;

const resolveItemWeight = (weight) => {
  const numeric = Number(weight);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.round(numeric * 100) / 100;
  }
  return FALLBACK_ITEM_WEIGHT_KG;
};

const roundWeight = (weight) => Math.round(Number(weight || 0) * 100) / 100;

function timingSafeSignatureEqual(expectedHex, providedHex) {
  try {
    const expected = Buffer.from(String(expectedHex || ""), "hex");
    const provided = Buffer.from(String(providedHex || ""), "hex");
    if (!expected.length || expected.length !== provided.length) return false;
    return crypto.timingSafeEqual(expected, provided);
  } catch {
    return false;
  }
}

async function fetchRazorpayPayment({ keyId, keySecret, paymentId }) {
  const response = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}`, {
    method: "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
    },
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  return { ok: response.ok, status: response.status, data };
}

async function fetchRazorpayOrderPayments({ keyId, keySecret, orderId }) {
  const response = await fetch(`https://api.razorpay.com/v1/orders/${orderId}/payments`, {
    method: "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
    },
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  return { ok: response.ok, status: response.status, data };
}

async function fetchRazorpayRefund({ keyId, keySecret, refundId }) {
  const response = await fetch(`https://api.razorpay.com/v1/refunds/${refundId}`, {
    method: "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
    },
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  return { ok: response.ok, status: response.status, data };
}

async function fetchRazorpayPaymentRefunds({ keyId, keySecret, paymentId }) {
  const response = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}/refunds`, {
    method: "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
    },
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  return { ok: response.ok, status: response.status, data };
}

async function recordPaymentEvent(order, eventData) {
  if (!order) return;
  try {
    order.paymentTimeline = order.paymentTimeline || [];
    order.paymentTimeline.push({
      event: eventData.event,
      status: eventData.status || "success",
      message: eventData.message,
      amount: eventData.amount,
      method: eventData.method,
      reference: eventData.reference,
      timestamp: new Date()
    });
    if (order.paymentTimeline.length > 30) {
      order.paymentTimeline = order.paymentTimeline.slice(-30);
    }
  } catch (err) {
    console.warn("[recordPaymentEvent] Failed to log event:", err.message);
  }
}

async function finalizePaidOrder({ order, userId, paymentId, bank, vpa }) {
  if (!order) return order;

  const alreadyCaptured =
    String(order.paymentStatus || "").toLowerCase() === "paid" ||
    Boolean(String(order.razorpayPaymentId || "").trim());
  if (alreadyCaptured) return order;

  order.status = "PLACED";
  order.orderStatus = "PLACED";
  order.paymentStatus = "paid";
  order.razorpayPaymentId = paymentId;
  if (bank) order.razorpayBank = bank;
  if (vpa) order.razorpayVpa = vpa;

  await recordPaymentEvent(order, {
    event: "GATEWAY_SUCCESS",
    message: `Payment captured via ${bank || vpa || "online"}`,
    amount: order.razorpayAmount,
    method: "RAZORPAY",
    reference: paymentId,
  });

  const walletAmount = order.walletAmount ?? 0;
  if (walletAmount > 0) {
    const wallet = await Wallet.findOne({ user: userId });
    if (wallet) {
      const debitAmount = Math.min(wallet.balance || 0, walletAmount);
      wallet.balance = Math.max(0, wallet.balance - debitAmount);
      wallet.transactions.push({
        amount: -debitAmount,
        type: "DEBIT",
        description: "Order payment (split)",
        order: order._id,
        balanceAfter: wallet.balance,
      });
      await wallet.save();

      await recordPaymentEvent(order, {
        event: "WALLET_DEBITED",
        message: "Wallet portion debited successfully",
        amount: debitAmount,
        method: "WALLET",
        balanceAfter: wallet.balance,
      });
    } else {
      await recordPaymentEvent(order, {
        event: "WALLET_FAILED",
        status: "failed",
        message: "Wallet balance insufficient at time of finalization",
        amount: walletAmount,
        method: "WALLET",
      });
    }
  }

  await recordPaymentEvent(order, {
    event: "FINALIZED",
    message: "Order payment process completed",
    status: "success",
  });

  await order.save();

  for (const item of order.items) {
    const product = item.product;
    const productId = product?._id || product;
    if (productId) {
      await Product.findByIdAndUpdate(productId, {
        $inc: { 
          stockQuantity: -Number(item.quantity || 1),
          soldCount: Number(item.quantity || 1)
        },
      });
    }
  }

  const cart = await Cart.findOne({ user: userId });
  if (cart) {
    cart.items = [];
    await cart.save();
  }

  return order;
}

/**
 * PROCESS SHIPROCKET DISPATCH (Helper)
 * Handles shipment creation, AWB generation, label, manifest, and pickup.
 */
async function processShiprocketDispatch(order) {
  let awbError = null;
  let shiprocketBalanceBefore = null;

  try {
    // Fetch user data for courier selection without re-fetching entire order
    const user = await User.findById(order.user?._id || order.user).select("name email phone");
    if (!user) return { ok: false, message: "User not found during dispatch" };

    // Create a temporary object for courier selection
    const orderWithUser = { ...order.toObject(), user };

    // Capture balance before (Extracting only the number to prevent CastError)
    const balanceData = await getShiprocketWalletBalance();
    shiprocketBalanceBefore = Number(balanceData?.balance ?? balanceData?.balance_amount ?? balanceData?.data?.balance_amount ?? 0);
    order.shiprocketBalanceBefore = shiprocketBalanceBefore;

    const courierSelection = await getShiprocketCourierSelection(orderWithUser);
    const selectedCourier = courierSelection.selectedCourier;

    if (!order.shiprocketShipmentId) {
      try {
        const srRes = await createShiprocketOrder(courierSelection.payload, { selectedCourier });
        if (srRes?.shipment_id || srRes?.data?.shipment_id) {
          const sId = srRes?.shipment_id || srRes?.data?.shipment_id;
          const oId = srRes?.order_id || srRes?.data?.order_id;
          order.shiprocketShipmentId = String(sId);
          order.shiprocketOrderId = String(oId);
        }
      } catch (srErr) {
        const payload = srErr.shiprocket || srErr.response?.data || {
          message: srErr.message,
          status: srErr.response?.status,
        };
        if (isShiprocketAccessError(payload)) {
          awbError = payload;
        } else {
          return { ok: false, message: extractShiprocketErrorMessage(payload), error: payload };
        }
      }
    }

    const hasAwb = Boolean(String(order.shiprocketAwb || "").trim());
    if (order.shiprocketShipmentId && !hasAwb) {
      try {
        const normalizedShipmentId = String(order.shiprocketShipmentId).split(",")[0].trim();
        let awbRes = await generateAWB(normalizedShipmentId, order.shiprocketCourierId || selectedCourier?.courier_id);
        if (Array.isArray(awbRes) && awbRes.length) {
          awbRes = awbRes[0];
        }

        console.log(`[SHIPROCKET_AWB_RES] Order ${order.orderId}:`, JSON.stringify(awbRes, null, 2));
        const awbCode = readAwbFromKnownKeys(awbRes);
        if (awbCode) {
          order.shiprocketAwb = String(awbCode);
          order.shiprocketBalanceWarning = null;
          order.trackingUrl = awbRes?.tracking_url ?? `https://shiprocket.co/tracking/${encodeURIComponent(awbCode)}`;

          const awbCharge = extractShiprocketCharge(awbRes);
          if (awbCharge) {
            order.shiprocketChargeAmount = awbCharge.amount;
            order.shiprocketChargeCurrency = awbCharge.currency;
          }
          
          // Documents & Pickup
          try { await generateLabel(normalizedShipmentId); } catch (e) {}
          try { await generateManifest(normalizedShipmentId); } catch (e) {}
          try { await schedulePickup(normalizedShipmentId); } catch (e) {}
        } else {
          const errMsg = extractShiprocketErrorMessage(awbRes);
          const awbMatch = errMsg.match(/Current AWB\s*(\d+)/i);
          if (awbMatch && awbMatch[1]) {
            order.shiprocketAwb = String(awbMatch[1]);
            order.trackingUrl = `https://shiprocket.co/tracking/${encodeURIComponent(awbMatch[1])}`;
            awbError = null;
          } else {
            awbError = { message: errMsg, response: awbRes };
          }
        }
      } catch (awbErr) {
        const payload = awbErr.shiprocket || awbErr.response?.data || { message: awbErr.message };
        const errMsg = extractShiprocketErrorMessage(payload);
        const awbMatch = errMsg.match(/Current AWB\s*(\d+)/i);
        if (awbMatch && awbMatch[1]) {
          order.shiprocketAwb = String(awbMatch[1]);
          order.trackingUrl = `https://shiprocket.co/tracking/${encodeURIComponent(awbMatch[1])}`;
          awbError = null;
        } else {
          awbError = payload;
        }
      }
    }

    // Final balance check
    const shiprocketBalanceAfter = await getShiprocketBalanceAmount();
    order.shiprocketBalanceAfter = shiprocketBalanceAfter;
    applyShiprocketBalanceDeduction(order, shiprocketBalanceBefore, shiprocketBalanceAfter);

    if (!order.shiprocketAwb) {
      const msg = awbError?.message || "Failed to generate AWB on Shiprocket";
      order.shiprocketMessage = msg;
      await order.save();
      return { ok: false, message: msg, error: awbError };
    }

    order.shiprocketMessage = `Deduction: INR ${order.shiprocketChargeAmount || 0}`;
    await order.save();
    return { ok: true, awbError, order };
  } catch (err) {
    return { ok: false, message: err.message };
  }
}

function getWebhookRawBody(req) {
  if (Buffer.isBuffer(req.body) && req.body.length) {
    return req.body;
  }

  if (Buffer.isBuffer(req.rawBody) && req.rawBody.length) {
    return req.rawBody;
  }

  if (typeof req.body === "string") {
    return Buffer.from(req.body, "utf8");
  }

  if (req.body && typeof req.body === "object") {
    return Buffer.from(JSON.stringify(req.body), "utf8");
  }

  return null;
}

/**
 * RAZORPAY WEBHOOK
 * POST /api/payment/webhook
 */
export const handleRazorpayWebhook = async (req, res) => {
  try {
    const webhookSecret = String(process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
    if (!webhookSecret) {
      return res.status(503).json({
        message: "Webhook secret not configured",
        code: "RAZORPAY_WEBHOOK_NOT_CONFIGURED",
      });
    }

    const signature = String(req.headers["x-razorpay-signature"] || "").trim();
    if (!signature) {
      return res.status(400).json({
        message: "Missing webhook signature",
        code: "MISSING_WEBHOOK_SIGNATURE",
      });
    }

    const rawBody = getWebhookRawBody(req);
    if (!rawBody) {
      return res.status(400).json({
        message: "Missing webhook payload",
        code: "MISSING_WEBHOOK_PAYLOAD",
      });
    }

    const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
    if (!timingSafeSignatureEqual(expected, signature)) {
      return res.status(400).json({
        message: "Invalid webhook signature",
        code: "INVALID_WEBHOOK_SIGNATURE",
      });
    }

    let payload = null;
    try {
      payload = JSON.parse(rawBody.toString("utf8"));
    } catch {
      return res.status(400).json({
        message: "Invalid webhook JSON payload",
        code: "INVALID_WEBHOOK_JSON",
      });
    }

    const eventName = String(payload?.event || "").toLowerCase();
    const paymentEntity = payload?.payload?.payment?.entity;
    const refundEntity = payload?.payload?.refund?.entity;
    const razorpayOrderId = String(paymentEntity?.order_id || refundEntity?.payment_id || "").trim();
    const razorpayPaymentId = String(paymentEntity?.id || refundEntity?.payment_id || "").trim();
    const razorpayRefundId = String(refundEntity?.id || "").trim();

    // Queue only refund-related webhook events for replay/audit.
    if (eventName.startsWith("refund.")) {
      try {
        const webhookEventId =
          String(req.headers["x-razorpay-event-id"] || "").trim() ||
          crypto.createHash("sha256").update(rawBody).digest("hex");
        await processWebhookEventWithProduction(
          webhookEventId,
          eventName,
          payload,
          signature,
          String(req.ip || ""),
          String(req.headers["user-agent"] || "")
        );
      } catch (queueErr) {
        console.warn("[webhook-queue] unable to queue event", queueErr?.message || queueErr);
      }
    }

    console.info("[razorpay-webhook]", {
      event: eventName || "unknown",
      paymentId: razorpayPaymentId || null,
      refundId: razorpayRefundId || null,
      orderId: razorpayOrderId || null,
    });

    if (
      eventName !== "payment.captured" &&
      eventName !== "payment.failed" &&
      eventName !== "order.paid" &&
      eventName !== "refund.created" &&
      eventName !== "refund.processed" &&
      eventName !== "refund.failed"
    ) {
      return res.status(200).json({ received: true, processed: false, ignoredEvent: eventName });
    }

    if (eventName === "refund.created" || eventName === "refund.processed" || eventName === "refund.failed") {
      const refundLookupId = razorpayRefundId || String(refundEntity?.refund_id || "").trim();
      const refundOrder = await Order.findOne({
        $or: [
          { razorpayRefundId: refundLookupId },
          { refundId: refundLookupId },
          { razorpayPaymentId: razorpayPaymentId || refundEntity?.payment_id || "" },
        ],
      });

      if (refundOrder) {
        const refundCreatedAt = Number.isFinite(Number(refundEntity?.created_at))
          ? new Date(Number(refundEntity.created_at) * 1000)
          : null;
        const refundProcessedAt = Number.isFinite(Number(refundEntity?.processed_at))
          ? new Date(Number(refundEntity.processed_at) * 1000)
          : null;
        refundOrder.razorpayRefundId = refundLookupId || refundOrder.razorpayRefundId;
        refundOrder.refundId = refundLookupId || refundOrder.refundId;
        refundOrder.refundGatewayStatus = String(refundEntity?.status || eventName.replace("refund.", "")).toLowerCase() || refundOrder.refundGatewayStatus || null;
        refundOrder.refundGatewayAmount = Number.isFinite(Number(refundEntity?.amount)) ? roundCurrency(Number(refundEntity.amount) / 100) : refundOrder.refundGatewayAmount;
        refundOrder.refundGatewayUpdatedAt = refundProcessedAt || refundCreatedAt || new Date();

        if (eventName === "refund.failed" || String(refundEntity?.status || "").toLowerCase() === "failed") {
          refundOrder.refundStatus = "failed";
          refundOrder.refundProcessed = false;
          refundOrder.refundCreditStatus = "none";
          refundOrder.paymentStatus = "refund_pending";
          refundOrder.refundFailureReason = refundEntity?.error_description || refundEntity?.error_reason || refundEntity?.error || "Refund failed on Razorpay";
          refundOrder.refundError = refundOrder.refundFailureReason;
          refundOrder.refundInProgress = false;

          await recordPaymentEvent(refundOrder, {
            event: "REFUND_FAILED",
            status: "failed",
            message: `Gateway refund failed: ${refundEntity?.error_description || "unknown error"}`,
            amount: refundOrder.refundGatewayAmount,
            method: "RAZORPAY",
            reference: refundLookupId,
          });
        } else if (String(refundEntity?.status || "").toLowerCase() === "processed" || eventName === "refund.processed") {
          const processedOn = refundProcessedAt || new Date();
          
          // Handle wallet credit for split payments if not already refunded
          if (Number(refundOrder.walletAmount || 0) > 0 && !refundOrder.walletRefunded) {
            try {
              const walletAmt = Number(refundOrder.walletAmount || 0);
              const walletCredit = await creditWalletRefund({
                order: refundOrder,
                amount: walletAmt,
                description: "Wallet portion of split refund (synced via webhook)",
              });
              refundOrder.walletRefunded = true;
              console.log(`[WEBHOOK_WALLET] Credited ${walletAmt} to user ${refundOrder.user} for order ${refundOrder._id}`);
            } catch (walletErr) {
              console.error("[WEBHOOK_WALLET_ERROR] Failed to credit wallet:", walletErr);
            }
          }

          const totalPaid = roundCurrency((refundOrder.razorpayAmount || 0) + (refundOrder.walletAmount || 0));
          const totalRefunded = roundCurrency((refundOrder.razorpayAmountRefunded || 0) + (refundOrder.walletAmountRefunded || 0));
          const isFullyRefunded = totalRefunded >= totalPaid;

          refundOrder.refundStatus = isFullyRefunded ? "completed" : "partial";
          refundOrder.refundProcessed = isFullyRefunded;
          refundOrder.paymentStatus = isFullyRefunded ? "refunded" : "paid";
          refundOrder.refundAt = processedOn;
          refundOrder.refundError = null;
          refundOrder.refundFailureReason = null;
          refundOrder.refundInProgress = false;

          await recordPaymentEvent(refundOrder, {
            event: "REFUND_SUCCESS",
            message: `Gateway refund processed: ₹${(refundOrder.refundGatewayAmount || 0).toFixed(2)}`,
            amount: refundOrder.refundGatewayAmount,
            method: "RAZORPAY",
            reference: refundLookupId,
          });

          if (refundOrder.walletRefunded) {
             await recordPaymentEvent(refundOrder, {
                event: "REFUND_SUCCESS",
                message: `Wallet refund credited: ₹${(refundOrder.walletAmount || 0).toFixed(2)}`,
                amount: refundOrder.walletAmount,
                method: "WALLET",
             });
          }


        } else {
          refundOrder.refundStatus = refundOrder.refundStatus === "none" ? "pending" : refundOrder.refundStatus;
          refundOrder.refundProcessed = false;
          refundOrder.refundCreditStatus = refundOrder.refundCreditStatus || "none";
          refundOrder.paymentStatus = "refund_pending";
          refundOrder.refundInProgress = false;
        }

        await refundOrder.save();
      }

      return res.status(200).json({
        received: true,
        processed: true,
        event: eventName,
        refundId: refundLookupId || null,
      });
    }

    const paymentStatus = String(paymentEntity?.status || "").toLowerCase();
    const paymentCurrency = String(paymentEntity?.currency || "").toUpperCase();
    const paymentAmountPaise = Number(paymentEntity?.amount || 0);

    if (eventName === "payment.failed") {
      return res.status(200).json({
        received: true,
        processed: true,
        event: eventName,
        paymentId: razorpayPaymentId || null,
      });
    }

    if (!razorpayOrderId || !razorpayPaymentId) {
      return res.status(400).json({
        message: "Missing payment identifiers in webhook",
        code: "INVALID_WEBHOOK_PAYLOAD",
      });
    }

    if (paymentStatus !== "captured") {
      return res.status(200).json({
        received: true,
        processed: false,
        ignoredReason: "payment_not_captured",
      });
    }

    const order = await Order.findOne({ razorpayOrderId }).populate("items.product");

    if (!order) {
      return res.status(200).json({
        received: true,
        processed: false,
        ignoredReason: "order_not_found",
      });
    }

    const alreadyCaptured =
      String(order.paymentStatus || "").toLowerCase() === "paid" ||
      Boolean(String(order.razorpayPaymentId || "").trim());

    if (alreadyCaptured) {
      if (order.razorpayPaymentId === razorpayPaymentId) {
        return res.status(200).json({ received: true, processed: true, idempotent: true });
      }

      return res.status(200).json({
        received: true,
        processed: false,
        ignoredReason: "order_already_processed",
      });
    }

    const duplicatePayment = await Order.findOne({
      _id: { $ne: order._id },
      razorpayPaymentId,
    }).select("_id");

    if (duplicatePayment) {
      return res.status(200).json({
        received: true,
        processed: false,
        ignoredReason: "duplicate_payment_reference",
      });
    }

    const expectedAmountPaise = Math.round(Number(order.razorpayAmount || 0) * 100);
    if (paymentAmountPaise !== expectedAmountPaise) {
      return res.status(400).json({
        message: "Payment amount mismatch",
        code: "PAYMENT_AMOUNT_MISMATCH",
      });
    }

    if (paymentCurrency && paymentCurrency !== "INR") {
      return res.status(400).json({
        message: "Payment currency mismatch",
        code: "PAYMENT_CURRENCY_MISMATCH",
      });
    }

    await finalizePaidOrder({
      order,
      userId: order.user,
      paymentId: razorpayPaymentId,
      bank: paymentEntity?.bank || null,
      vpa: paymentEntity?.vpa || null,
    });

    return res.status(200).json({
      received: true,
      processed: true,
      orderId: order._id,
      razorpayOrderId,
      razorpayPaymentId,
    });
  } catch (err) {
    console.error("[razorpay-webhook] processing error", err);
    return res.status(500).json({
      message: "Webhook processing failed",
      code: "WEBHOOK_PROCESSING_FAILED",
    });
  }
};

/**
 * CREATE PAYMENT ORDER (Checkout - Online / Wallet / Split)
 * POST /api/payment/create-order
 * Body: { shippingAddress?, notes?, walletAmount?: number }
 * walletAmount: amount to deduct from wallet (0 = Razorpay only)
 *
 * Flow:
 * - walletAmount = total → wallet only, order PLACED immediately
 * - walletAmount < total → wallet + Razorpay for remainder
 * - walletAmount = 0 → Razorpay only
 */
export const createPaymentOrder = async (req, res) => {
  try {
    let razorpay;
    try {
      razorpay = getValidatedRazorpayConfig();
    } catch (cfgErr) {
      return res.status(503).json({
        message: cfgErr.message || "Payment gateway not configured",
        code: cfgErr.code || "PAYMENT_GATEWAY_NOT_CONFIGURED",
      });
    }
    const RAZORPAY_KEY_ID = razorpay.keyId;
    const RAZORPAY_KEY_SECRET = razorpay.keySecret;

    const { shippingAddress, notes, walletAmount: reqWalletAmount = 0 } = req.body;

    if (!shippingAddress || typeof shippingAddress !== "object") {
      return res.status(400).json({
        message: "Shipping address is required",
        code: "SHIPPING_ADDRESS_REQUIRED",
      });
    }

    const normalizedShippingAddress = {
      shopName: String(shippingAddress.shopName || "").trim(),
      address: String(shippingAddress.address || "").trim(),
      phone: String(shippingAddress.phone || "").trim(),
      city: String(shippingAddress.city || "").trim(),
      state: String(shippingAddress.state || "").trim(),
      pincode: String(shippingAddress.pincode || "").trim(),
    };

    // Infer state from pincode if not provided
    if (!normalizedShippingAddress.state && normalizedShippingAddress.pincode.length >= 2) {
      const pincodePrefix = parseInt(normalizedShippingAddress.pincode.slice(0, 2), 10);
      const pincodeToState = {
        11: "Delhi", 12: "Haryana", 13: "Uttar Pradesh", 14: "Punjab", 15: "Punjab",
        16: "Chandigarh", 17: "Himachal Pradesh", 18: "Jammu and Kashmir", 19: "Punjab",
        20: "Maharashtra", 21: "Madhya Pradesh", 22: "Madhya Pradesh", 23: "Uttar Pradesh",
        24: "Uttar Pradesh", 25: "Uttar Pradesh", 26: "Uttar Pradesh", 27: "Uttar Pradesh",
        28: "Uttar Pradesh", 29: "Uttar Pradesh", 30: "Rajasthan", 31: "Rajasthan",
        32: "Rajasthan", 33: "Punjab", 34: "Rajasthan", 36: "Gujarat", 37: "Gujarat",
        38: "Gujarat", 39: "Gujarat", 40: "Maharashtra", 41: "Maharashtra", 42: "Maharashtra",
        43: "Maharashtra", 44: "Maharashtra", 45: "Madhya Pradesh", 46: "Madhya Pradesh",
        48: "Madhya Pradesh", 49: "Chhattisgarh", 50: "Telangana", 51: "Andhra Pradesh",
        52: "Andhra Pradesh", 53: "Andhra Pradesh", 56: "Karnataka", 57: "Karnataka",
        58: "Karnataka", 59: "Karnataka", 60: "Tamil Nadu", 61: "Tamil Nadu", 62: "Tamil Nadu",
        63: "Tamil Nadu", 64: "Tamil Nadu", 67: "Andhra Pradesh", 68: "Kerala",
        69: "Kerala", 70: "West Bengal", 71: "West Bengal", 72: "West Bengal",
        73: "West Bengal", 74: "West Bengal", 75: "Odisha", 76: "Odisha", 77: "Odisha",
        78: "Assam", 79: "Assam", 80: "Bihar", 81: "Bihar", 82: "Jharkhand",
        83: "Uttar Pradesh", 84: "Bihar", 85: "Jharkhand", 91: "Uttar Pradesh",
      };
      normalizedShippingAddress.state = pincodeToState[pincodePrefix] || "Uttar Pradesh";
    }

    // Default state to Uttar Pradesh if still missing
    if (!normalizedShippingAddress.state) {
      normalizedShippingAddress.state = "Uttar Pradesh";
    }

    if (
      !normalizedShippingAddress.address ||
      !normalizedShippingAddress.city ||
      !normalizedShippingAddress.pincode ||
      !normalizedShippingAddress.phone ||
      !normalizedShippingAddress.state
    ) {
      return res.status(400).json({
        message: "Address, city, pincode, phone and state are required",
        code: "INVALID_SHIPPING_ADDRESS",
      });
    }

    const cart = await Cart.findOne({ user: req.user._id }).populate("items.product");
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ message: "Cart is empty", code: "CART_EMPTY" });
    }

    let cartAdjusted = false;
    const adjustments = [];
    const nextCartItems = [];

    for (const item of cart.items) {
      const product = item.product;
      const requestedQty = Math.max(1, Number(item.quantity || 1));

      if (!product || !product.isActive) {
        cartAdjusted = true;
        adjustments.push({
          productId: product?._id ? String(product._id) : null,
          productName: product?.productName || "Unknown product",
          previousQty: requestedQty,
          newQty: 0,
          reason: "product_not_available",
        });
        continue;
      }

      const availableStock = Number(product.stockQuantity ?? 0);

      if (availableStock <= 0) {
        cartAdjusted = true;
        adjustments.push({
          productId: String(product._id),
          productName: product.productName,
          previousQty: requestedQty,
          newQty: 0,
          reason: "out_of_stock",
        });
        continue;
      }

      if (requestedQty > availableStock) {
        cartAdjusted = true;
        adjustments.push({
          productId: String(product._id),
          productName: product.productName,
          previousQty: requestedQty,
          newQty: availableStock,
          reason: "reduced_to_available_stock",
        });
        item.quantity = availableStock;
      }

      nextCartItems.push(item);
    }

    if (cartAdjusted) {
      cart.items = nextCartItems.map((item) => ({
        product: item.product?._id || item.product,
        quantity: item.quantity,
        weight: resolveItemWeight(item.product?.weight ?? item.weight),
      }));
      await cart.save();
      await cart.populate("items.product");
    }

    if (!cart.items.length) {
      const hasUnavailableProducts = adjustments.some(
        (a) => a?.reason === "product_not_available" || a?.reason === "out_of_stock",
      );
      return res.status(200).json({
        success: false,
        requiresCartReview: true,
        message: hasUnavailableProducts
          ? "Some products are no longer available. Please review your cart."
          : "All items in cart are out of stock",
        code: "CART_EMPTY_AFTER_SYNC",
        adjustments,
      });
    }

    let totalAmount = 0;
    let totalGstAmount = 0;
    const orderItems = [];

    for (const item of cart.items) {
      const product = item.product;

      const pricing = calculateLinePricing(
        {
          sellingPrice: product.sellingPrice,
          discountPercent: product.discountPercent,
          gstPercent: product.gstPercent,
          gstMode: product.gstMode,
        },
        item.quantity,
      );

      totalAmount += pricing.lineSubtotal;
      totalGstAmount += pricing.lineGstAmount;

      const itemWeight = resolveItemWeight(product.weight ?? item.weight);
      if (!(Number(product.weight) > 0)) {
        console.warn("Missing product weight, using fallback", {
          productId: String(product._id),
          fallbackWeightKg: FALLBACK_ITEM_WEIGHT_KG,
        });
      }

      orderItems.push({
        product: product._id,
        productName: product.productName,
        quantity: item.quantity,
        price: pricing.finalSellingPrice,
        mrp: product.mrp,
        discountPercent: pricing.discountPercent,
        gstPercent: pricing.gstPercent,
        gstMode: pricing.gstMode,
        gstAmount: pricing.lineGstAmount,
        lineSubtotal: pricing.lineSubtotal,
        lineTotal: pricing.lineTotal,
        weight: itemWeight,
      });
    }

    const totalWeightRaw = orderItems.reduce((total, item) => {
      const itemWeight = resolveItemWeight(item.weight);
      return total + itemWeight * Number(item.quantity || 1);
    }, 0);
    const totalWeight = Math.max(0.01, roundWeight(totalWeightRaw));

    const payableAmountRupee = Math.round((totalAmount + totalGstAmount) * 100) / 100;

    const minCheckoutDoc = await Config.findOne({ key: MIN_CHECKOUT_AMOUNT_KEY });
    const minCheckoutAmount = Math.round(
      Math.max(0, Number(minCheckoutDoc?.value) || 0) * 100
    ) / 100;

    if (minCheckoutAmount > 0 && payableAmountRupee < minCheckoutAmount) {
      return res.status(400).json({
        message: `Minimum checkout amount is ₹${minCheckoutAmount.toFixed(2)}. Please add more items to continue.`,
        code: "MIN_CHECKOUT_NOT_MET",
        minimumCheckoutAmount: minCheckoutAmount,
        currentCheckoutAmount: payableAmountRupee,
        shortBy: Math.round((minCheckoutAmount - payableAmountRupee) * 100) / 100,
      });
    }

    if (payableAmountRupee <= 0) {
      return res.status(400).json({
        message: "Unable to create order for zero amount",
        code: "INVALID_ORDER_AMOUNT",
      });
    }

    const parsedWalletAmount = Number(reqWalletAmount);
    let walletAmount = Number.isFinite(parsedWalletAmount)
      ? Math.round(parsedWalletAmount * 100) / 100
      : 0;
    if (walletAmount < 0) walletAmount = 0;
    if (walletAmount > payableAmountRupee) walletAmount = payableAmountRupee;

    let wallet = null;
    if (walletAmount > 0) {
      wallet = await Wallet.findOne({ user: req.user._id });
      if (!wallet) wallet = await Wallet.create({ user: req.user._id, balance: 0 });
      if (wallet.balance < walletAmount) {
        walletAmount = Math.round((wallet.balance || 0) * 100) / 100;
      }
    }

    const razorpayAmountRupee = Math.round((payableAmountRupee - walletAmount) * 100) / 100;
    const razorpayAmountPaise = Math.round(razorpayAmountRupee * 100);

    const user = await User.findById(req.user._id);

    // Reuse a very recent unpaid Razorpay order to avoid duplicate order creation
    // when users tap "Place Order" repeatedly.
    if (razorpayAmountRupee > 0) {
      const recentThreshold = new Date(Date.now() - 15 * 60 * 1000);
      const recentPendingOrder = await Order.findOne({
        user: req.user._id,
        status: "PENDING_PAYMENT",
        paymentStatus: "unpaid",
        paymentMethod: "ONLINE",
        createdAt: { $gte: recentThreshold },
        razorpayAmount: razorpayAmountRupee,
        walletAmount,
        razorpayOrderId: { $exists: true, $ne: null },
        $or: [{ razorpayPaymentId: { $exists: false } }, { razorpayPaymentId: null }, { razorpayPaymentId: "" }],
      }).sort({ createdAt: -1 });

      if (recentPendingOrder) {
        return res.status(200).json({
          message: "Resume unpaid payment",
          orderId: recentPendingOrder._id,
          razorpayOrderId: recentPendingOrder.razorpayOrderId,
          amount: recentPendingOrder.razorpayAmount,
          walletUsed: recentPendingOrder.walletAmount || 0,
          cartAdjusted,
          adjustments,
          currency: "INR",
          keyId: RAZORPAY_KEY_ID || null,
          reusedPendingOrder: true,
        });
      }
    }

    const order = await Order.create({
      user: req.user._id,
      createdBy: user?.createdBy || null,
      items: orderItems,
      cartItems: orderItems.map((item) => ({
        product: item.product,
        quantity: item.quantity,
        weight: item.weight,
      })),
      totalAmount,
      totalGstAmount,
      payableAmount: payableAmountRupee,
      totalWeight,
      walletAmount,
      razorpayAmount: razorpayAmountRupee,
      status: walletAmount >= payableAmountRupee ? "PLACED" : "PENDING_PAYMENT",
      orderStatus: walletAmount >= payableAmountRupee ? "PLACED" : "PENDING_PAYMENT",
      paymentStatus: walletAmount >= payableAmountRupee ? "paid" : "unpaid",
      paymentMethod: "ONLINE",
      shippingAddress: normalizedShippingAddress,
      notes,
    });

    // Wallet-only: deduct wallet, reduce stock, clear cart
    if (walletAmount >= payableAmountRupee) {
      const bal = wallet.balance - walletAmount;
      wallet.balance = Math.max(0, bal);
      wallet.transactions.push({
        amount: -walletAmount,
        type: "DEBIT",
        description: "Order payment",
        order: order._id,
        balanceAfter: wallet.balance,
      });
      await wallet.save();

      for (const item of cart.items) {
        const product = item.product;
        if (product?._id) {
          await Product.findByIdAndUpdate(product._id, {
            $inc: { stockQuantity: -item.quantity },
          });
        }
      }
      cart.items = [];
      await cart.save();

      await recordPaymentEvent(order, {
        event: "INITIATED",
        message: "Order initiated (Wallet only)",
        amount: walletAmount,
        method: "WALLET",
      });

      await recordPaymentEvent(order, {
        event: "WALLET_DEBITED",
        message: "Wallet payment successful",
        amount: walletAmount,
        method: "WALLET",
      });

      await recordPaymentEvent(order, {
        event: "FINALIZED",
        message: "Order placed successfully via wallet",
      });

      await order.save();

      return res.status(201).json({
        message: "Order placed successfully (Wallet)",
        orderId: order._id,
        paidByWallet: true,
        walletUsed: walletAmount,
        cartAdjusted,
        adjustments,
      });
    }

    if (razorpayAmountPaise <= 0) {
      return res.status(201).json({
        message: "Order created",
        orderId: order._id,
        amount: 0,
        walletUsed: walletAmount,
        paidByWallet: false,
        cartAdjusted,
        adjustments,
        currency: "INR",
        keyId: RAZORPAY_KEY_ID,
      });
    }

    if (razorpayAmountPaise < 100) {
      await Order.findByIdAndUpdate(order._id, {
        status: "CANCELLED",
        orderStatus: "CANCELLED",
        paymentStatus: "failed",
      });
      return res.status(400).json({
        message: "Minimum online payable amount is ₹1.00",
        code: "RAZORPAY_MIN_AMOUNT_NOT_MET",
        minAmountRupee: 1,
        requestedAmountPaise: razorpayAmountPaise,
      });
    }

    // Create Razorpay order using SDK
    let razorpayOrder;
    try {
      const razorpayClient = new Razorpay({
        key_id: RAZORPAY_KEY_ID,
        key_secret: RAZORPAY_KEY_SECRET,
      });

      razorpayOrder = await razorpayClient.orders.create({
        amount: razorpayAmountPaise,
        currency: "INR",
        receipt: order._id.toString(),
        notes: {
          orderId: order._id.toString(),
          userId: String(req.user._id),
          totalAmount: payableAmountRupee,
          walletAmount,
        },
      });
    } catch (sdkErr) {
      await Order.findByIdAndUpdate(order._id, {
        status: "CANCELLED",
        orderStatus: "CANCELLED",
        paymentStatus: "failed",
      });
      const gatewayDescription = sdkErr?.error?.description || sdkErr?.description;
      const errorMsg = gatewayDescription || sdkErr?.message || "Failed to create Razorpay order";

      const isMinAmount = /minimum amount allowed/i.test(errorMsg);
      const isRateLimited = /too many requests|rate limit/i.test(errorMsg);
      return res.status(isMinAmount ? 400 : isRateLimited ? 429 : 502).json({
        message: errorMsg,
        code: isMinAmount
          ? "RAZORPAY_MIN_AMOUNT_NOT_MET"
          : isRateLimited
            ? "RAZORPAY_RATE_LIMIT"
            : "RAZORPAY_CREATE_ORDER_FAILED",
        retryable: isRateLimited,
      });
    }

    if (!razorpayOrder?.id) {
      await Order.findByIdAndUpdate(order._id, {
        status: "CANCELLED",
        orderStatus: "CANCELLED",
        paymentStatus: "failed",
      });
      return res.status(502).json({
        message: "Razorpay order creation returned invalid response",
        code: "RAZORPAY_INVALID_RESPONSE",
      });
    }

    order.razorpayOrderId = razorpayOrder.id;
    
    await recordPaymentEvent(order, {
      event: "INITIATED",
      message: order.walletAmount > 0 
        ? `Order initiated with split payment (₹${order.walletAmount} Wallet + ₹${order.razorpayAmount} Online)`
        : "Order initiated (Online only)",
      amount: order.payableAmount,
      method: order.walletAmount > 0 ? "SPLIT" : "RAZORPAY",
      reference: razorpayOrder.id,
    });

    await order.save();

    res.status(201).json({
      message: "Order created. Complete payment to confirm.",
      orderId: order._id,
      razorpayOrderId: razorpayOrder.id,
      amount: razorpayAmountRupee,
      walletUsed: walletAmount,
      cartAdjusted,
      adjustments,
      currency: "INR",
      keyId: RAZORPAY_KEY_ID || null,
    });
  } catch (err) {
    console.error("[createPaymentOrder] Error:", err);
    res.status(500).json({ 
      message: "Server error", 
      error: err?.message,
      code: "CREATE_ORDER_FAILED" 
    });
  }
};

/**
 * VERIFY PAYMENT
 * POST /api/payment/verify-payment
 * Body: { razorpayOrderId, razorpayPaymentId, razorpaySignature }
 * On success: deducts wallet (if any), updates order to PLACED, reduces stock, clears cart
 */
export const verifyPayment = async (req, res) => {
  try {
    let razorpay;
    try {
      razorpay = getValidatedRazorpayConfig();
    } catch (cfgErr) {
      return res.status(503).json({
        message: cfgErr.message || "Payment gateway not configured",
        code: cfgErr.code || "PAYMENT_GATEWAY_NOT_CONFIGURED",
      });
    }
    const RAZORPAY_KEY_ID = razorpay.keyId;
    const RAZORPAY_KEY_SECRET = razorpay.keySecret;

    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({
        message: "Missing payment details",
        code: "MISSING_PAYMENT_DETAILS",
      });
    }

    const order = await Order.findOne({
      razorpayOrderId,
      user: req.user._id,
    }).populate("items.product");

    if (!order) {
      return res.status(404).json({
        message: "Order not found or already processed",
        code: "ORDER_NOT_FOUND",
      });
    }

    const alreadyCaptured =
      String(order.paymentStatus || "").toLowerCase() === "paid" ||
      Boolean(String(order.razorpayPaymentId || "").trim());

    if (alreadyCaptured) {
      if (order.razorpayPaymentId && order.razorpayPaymentId === razorpayPaymentId) {
        return res.status(200).json({
          message: "Payment already verified",
          code: "PAYMENT_ALREADY_VERIFIED",
          order,
        });
      }

      return res.status(409).json({
        message: "Order is already processed with a different payment reference",
        code: "ORDER_ALREADY_PROCESSED",
      });
    }

    const duplicatePayment = await Order.findOne({
      _id: { $ne: order._id },
      razorpayPaymentId,
    }).select("_id");

    if (duplicatePayment) {
      return res.status(409).json({
        message: "Payment reference already used",
        code: "DUPLICATE_PAYMENT_REFERENCE",
      });
    }

    const body = razorpayOrderId + "|" + razorpayPaymentId;
    const expected = crypto
      .createHmac("sha256", RAZORPAY_KEY_SECRET)
      .update(body)
      .digest("hex");
    const verified = timingSafeSignatureEqual(expected, razorpaySignature);

    if (!verified) {
      return res.status(400).json({
        message: "Payment verification failed",
        code: "PAYMENT_VERIFICATION_FAILED",
      });
    }

    const gatewayPayment = await fetchRazorpayPayment({
      keyId: RAZORPAY_KEY_ID,
      keySecret: RAZORPAY_KEY_SECRET,
      paymentId: razorpayPaymentId,
    });

    if (!gatewayPayment.ok || !gatewayPayment.data?.id) {
      return res.status(502).json({
        message: "Unable to validate payment with Razorpay",
        code: "RAZORPAY_VERIFY_FETCH_FAILED",
      });
    }

    const paymentData = gatewayPayment.data;
    const expectedAmountPaise = Math.round(Number(order.razorpayAmount || 0) * 100);
    const paymentAmountPaise = Number(paymentData.amount || 0);
    const paymentStatus = String(paymentData.status || "").toLowerCase();

    if (paymentData.order_id !== razorpayOrderId) {
      return res.status(400).json({
        message: "Payment order mismatch",
        code: "PAYMENT_ORDER_MISMATCH",
      });
    }

    if (String(paymentData.currency || "") !== "INR") {
      return res.status(400).json({
        message: "Invalid payment currency",
        code: "PAYMENT_CURRENCY_MISMATCH",
      });
    }

    if (paymentAmountPaise !== expectedAmountPaise) {
      return res.status(400).json({
        message: "Payment amount mismatch",
        code: "PAYMENT_AMOUNT_MISMATCH",
      });
    }

    if (paymentStatus !== "captured") {
      return res.status(409).json({
        message: "Payment is not captured yet",
        code: "PAYMENT_NOT_CAPTURED_YET",
      });
    }

    await finalizePaidOrder({
      order,
      userId: req.user._id,
      paymentId: razorpayPaymentId,
      bank: paymentData.bank || null,
      vpa: paymentData.vpa || null,
    });

    res.json({
      message: "Payment verified. Order confirmed.",
      order,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error", code: "VERIFY_PAYMENT_FAILED" });
  }
};

/**
 * GET PAYMENT STATUS
 * GET /api/payment/status/:razorpayOrderId
 * Returns: { status: "paid" | "pending", orderStatus }
 */
export const getPaymentStatus = async (req, res) => {
  try {
    let razorpay;
    try {
      razorpay = getValidatedRazorpayConfig();
    } catch (cfgErr) {
      return res.status(503).json({
        message: cfgErr.message || "Payment gateway not configured",
        code: cfgErr.code || "PAYMENT_GATEWAY_NOT_CONFIGURED",
      });
    }

    const RAZORPAY_KEY_ID = razorpay.keyId;
    const RAZORPAY_KEY_SECRET = razorpay.keySecret;
    const { razorpayOrderId } = req.params;

    if (!razorpayOrderId) {
      return res.status(400).json({
        message: "razorpayOrderId is required",
        code: "MISSING_ORDER_ID",
      });
    }

    const order = await Order.findOne({
      razorpayOrderId,
      user: req.user._id,
    }).populate("items.product");

    if (!order) {
      return res.status(404).json({
        message: "Order not found",
        code: "ORDER_NOT_FOUND",
      });
    }

    if (order.razorpayPaymentId) {
      return res.json({
        status: "paid",
        orderStatus: order.status,
        paymentId: String(order.razorpayPaymentId),
      });
    }

    const gateway = await fetchRazorpayOrderPayments({
      keyId: RAZORPAY_KEY_ID,
      keySecret: RAZORPAY_KEY_SECRET,
      orderId: razorpayOrderId,
    });

    if (!gateway.ok) {
      return res.status(502).json({
        status: "unknown",
        message: "Unable to fetch payment status from Razorpay",
        code: "RAZORPAY_STATUS_FETCH_FAILED",
      });
    }

    const payments = Array.isArray(gateway?.data?.items) ? gateway.data.items : [];
    const paidPayment = payments.find((p) => {
      const s = String(p?.status || "").toLowerCase();
      return s === "captured";
    });

    if (paidPayment?.id) {
      try {
        await finalizePaidOrder({
          order,
          userId: req.user._id,
          paymentId: String(paidPayment.id),
        });
      } catch (finalizeErr) {
        return res.status(500).json({
          status: "unknown",
          message: "Payment captured but finalization failed",
          code: "ORDER_FINALIZATION_FAILED",
        });
      }
      return res.json({
        status: "paid",
        orderStatus: "PLACED",
        paymentId: String(paidPayment.id),
      });
    }

    return res.json({ status: "pending", orderStatus: order.status });
  } catch (err) {
    return res.status(500).json({
      message: "Server error",
      code: "GET_PAYMENT_STATUS_FAILED",
    });
  }
};

const getShipmentIdFromShiprocketResponse = (srRes) => {
  const candidates = [
    srRes?.shipment_id,
    srRes?.shipmentId,
    srRes?.data?.shipment_id,
    srRes?.data?.shipmentId,
    srRes?.response?.shipment_id,
    srRes?.response?.shipmentId,
    srRes?.shipments?.[0]?.id,
    srRes?.shipments?.[0]?.shipment_id,
    srRes?.data?.shipments?.[0]?.id,
    srRes?.data?.shipments?.[0]?.shipment_id,
    srRes?.response?.data?.shipments?.[0]?.id,
    srRes?.response?.data?.shipments?.[0]?.shipment_id,
  ];

  for (const value of candidates) {
    if (value == null) continue;
    if (Array.isArray(value)) {
      const first = value.find((item) => item != null && String(item).trim());
      if (first != null) return String(first).trim();
      continue;
    }
    const text = String(value).trim();
    if (text) return text;
  }

  return null;
};

const getShiprocketOrderIdFromResponse = (srRes) => {
  const candidates = [
    srRes?.order_id,
    srRes?.orderId,
    srRes?.data?.order_id,
    srRes?.data?.orderId,
    srRes?.response?.order_id,
    srRes?.response?.orderId,
    srRes?.shipments?.[0]?.order_id,
    srRes?.shipments?.[0]?.orderId,
    srRes?.data?.shipments?.[0]?.order_id,
    srRes?.data?.shipments?.[0]?.orderId,
    srRes?.response?.data?.order_id,
    srRes?.response?.data?.orderId,
    srRes?.response?.data?.shipments?.[0]?.order_id,
    srRes?.response?.data?.shipments?.[0]?.orderId,
  ];

  for (const value of candidates) {
    if (value == null) continue;
    const text = String(value).trim();
    if (text) return text;
  }

  return null;
};

const explainShiprocketShipmentIssue = (srRes) => {
  const message =
    srRes?.message ||
    srRes?.error ||
    srRes?.data?.message ||
    srRes?.response?.message ||
    srRes?.response?.data?.message ||
    srRes?.errors?.[0]?.message ||
    srRes?.data?.errors?.[0]?.message;

  const cleanMessage = String(message || "").trim();
  if (!cleanMessage) {
    return "Shiprocket did not return shipment_id. Check pickup location, shipping address, pincode, and credentials.";
  }

  return `Shiprocket did not return shipment_id: ${cleanMessage}`;
};

const readAwbFromKnownKeys = (payload) => {
  const isValidAwb = (value) => {
    const text = String(value || "").trim();
    if (!text) return false;
    if (text.length < 6 || text.length > 80) return false;
    if (/\s/.test(text)) return false;
    if (/https?:\/\//i.test(text)) return false;
    if (!/[0-9]/.test(text)) return false;
    if (!/^[A-Za-z0-9_-]+$/.test(text)) return false;
    return true;
  };

  const direct = [
    payload?.awb_code,
    payload?.awb,
    payload?.awbCode,
    payload?.awb_number,
    payload?.data?.awb_code,
    payload?.data?.awb,
    payload?.data?.awbCode,
    payload?.data?.awb_number,
    payload?.data?.awb_assignments?.[0]?.awb_code,
    payload?.data?.awb_assignement_details?.[0]?.awb,
    payload?.response?.awb_code,
    payload?.response?.awb,
    payload?.response?.awbCode,
    payload?.response?.awb_number,
    payload?.response?.data?.awb_code,
    payload?.response?.data?.awb,
    payload?.response?.data?.awbCode,
    payload?.response?.data?.awb_number,
    payload?.response?.data?.awb_assignments?.[0]?.awb_code,
    payload?.response?.data?.awb_assignement_details?.[0]?.awb,
  ].find((v) => (typeof v === "string" || typeof v === "number") && isValidAwb(v));
  if (direct != null && String(direct).trim()) return String(direct).trim();

  const scan = (node) => {
    if (!node || typeof node !== "object") return null;
    for (const [key, value] of Object.entries(node)) {
      if (
        key.toLowerCase().includes("awb") &&
        (typeof value === "string" || typeof value === "number") &&
        isValidAwb(value)
      ) {
        const text = String(value).trim();
        if (text) return text;
      }
      if (value && typeof value === "object") {
        const nested = scan(value);
        if (nested) return nested;
      }
    }
    return null;
  };

  return scan(payload);
};

const extractShiprocketCharge = (payload) => {
  const currencyCandidates = [
    payload?.currency,
    payload?.data?.currency,
    payload?.response?.currency,
    payload?.response?.data?.currency,
  ];

  const currency =
    currencyCandidates
      .map((v) => String(v || "").trim().toUpperCase())
      .find((v) => /^[A-Z]{3}$/.test(v)) || "INR";

  const directCandidates = [
    payload?.shipping_charges,
    payload?.shipping_charge,
    payload?.courier_charges,
    payload?.courier_charge,
    payload?.freight_charge,
    payload?.freight_charges,
    payload?.total_charges,
    payload?.data?.shipping_charges,
    payload?.data?.shipping_charge,
    payload?.data?.courier_charges,
    payload?.data?.courier_charge,
    payload?.data?.freight_charge,
    payload?.data?.freight_charges,
    payload?.response?.shipping_charges,
    payload?.response?.shipping_charge,
    payload?.response?.courier_charges,
    payload?.response?.courier_charge,
    payload?.response?.freight_charge,
    payload?.response?.freight_charges,
    payload?.response?.data?.shipping_charges,
    payload?.response?.data?.shipping_charge,
    payload?.response?.data?.courier_charges,
    payload?.response?.data?.courier_charge,
    payload?.response?.data?.freight_charge,
    payload?.response?.data?.freight_charges,
  ];

  const parseNumber = (value) => {
    let numericValue = value;
    if (typeof value === "string") {
      const cleaned = value.replace(/,/g, "").replace(/[^0-9.-]/g, "").trim();
      numericValue = cleaned;
    }
    const num = Number(numericValue);
    if (!Number.isFinite(num)) return null;
    if (num <= 0) return null;
    return Math.round(num * 100) / 100;
  };

  const visited = new Set();
  const scan = (node) => {
    if (!node || typeof node !== "object") return null;
    if (visited.has(node)) return null;
    visited.add(node);

    const keys = [
      "shipping_charges", "shipping_charge", "courier_charges", "courier_charge",
      "freight_charge", "freight_charges", "total_charges", "rate", "courier_rate",
      "estimated_freight_charge", "applied_weight_amount"
    ];
    for (const k of keys) {
      const val = parseNumber(node[k]);
      if (val != null) return val;
    }

    for (const [key, val] of Object.entries(node)) {
      if (val && typeof val === "object") {
        const res = scan(val);
        if (res != null) return res;
      }
    }
    return null;
  };

  const amount = scan(payload);
  if (amount != null) return { amount, currency };
  return null;
};

const syncShiprocketCourierSelection = (order, selectedCourier) => {
  if (!selectedCourier) return;

  const courierId = String(selectedCourier.courier_id || selectedCourier.courierId || "").trim();
  const courierName = String(selectedCourier.courier_name || selectedCourier.courierName || "").trim();

  if (courierId) {
    order.shiprocketCourierId = courierId;
  }

  if (courierName) {
    order.shiprocketCourierName = courierName;
  }

  const rate = Number(selectedCourier.rate);
  if (Number.isFinite(rate)) {
    order.shiprocketCourierRate = Math.round(rate * 100) / 100;
  }

  const rating = Number(selectedCourier.rating);
  if (Number.isFinite(rating)) {
    order.shiprocketCourierRating = Math.round(rating * 100) / 100;
  }

  const chargeableWeight = Number(selectedCourier.chargeable_weight);
  if (Number.isFinite(chargeableWeight)) {
    order.shiprocketChargeableWeight = Math.round(chargeableWeight * 100) / 100;
  }

  const estimatedDeliveryDays = Number(selectedCourier.estimated_delivery_days);
  if (Number.isFinite(estimatedDeliveryDays)) {
    order.shiprocketEstimatedDeliveryDays = Math.max(0, Math.round(estimatedDeliveryDays));
  }
};

const ensureShiprocketShipment = async (order) => {
  if (order.shiprocketShipmentId) {
    return String(order.shiprocketShipmentId).split(",")[0].trim();
  }

  const orderWithUser = await Order.findById(order._id).populate("user", "name email phone");
  const courierSelection = await getShiprocketCourierSelection(orderWithUser);
  const forShiprocket = courierSelection.payload;
  const srRes = await createShiprocketOrder(forShiprocket);
  const charge = extractShiprocketCharge(srRes);
  const shipmentId = getShipmentIdFromShiprocketResponse(srRes);
  const shiprocketOrderId = getShiprocketOrderIdFromResponse(srRes);

  if (!shipmentId) {
    return null;
  }

  order.shiprocketShipmentId = String(shipmentId);
  if (shiprocketOrderId && shiprocketOrderId !== String(order.orderId || order._id || "")) {
    order.shiprocketOrderId = String(shiprocketOrderId);
  }
  syncShiprocketCourierSelection(order, courierSelection.selectedCourier);
  if (charge) {
    order.shiprocketChargeAmount = charge.amount;
    order.shiprocketChargeCurrency = charge.currency;
    order.shiprocketMessage = `Shiprocket charge deducted: ${charge.currency} ${charge.amount.toFixed(2)}`;
  }
  await order.save();
  return String(shipmentId);
};

const extractShiprocketErrorMessage = (payload) => {
  const toText = (value) => {
    if (value == null) return "";
    if (typeof value === "string") return value.trim();
    if (typeof value === "number" || typeof value === "boolean") return String(value).trim();
    return "";
  };

  const explicitCandidates = [
    payload?.message,
    payload?.error,
    payload?.detail,
    payload?.reason,
    payload?.data?.message,
    payload?.data?.error,
    payload?.data?.detail,
    payload?.data?.reason,
    payload?.response?.message,
    payload?.response?.error,
    payload?.response?.detail,
    payload?.response?.reason,
    payload?.response?.data?.message,
    payload?.response?.data?.error,
    payload?.response?.data?.detail,
    payload?.response?.data?.reason,
    payload?.errors?.[0]?.message,
    payload?.errors?.[0],
    payload?.data?.errors?.[0]?.message,
    payload?.data?.errors?.[0],
    payload?.response?.data?.errors?.[0]?.message,
    payload?.response?.data?.errors?.[0],
  ];

  for (const candidate of explicitCandidates) {
    const text = toText(candidate);
    if (text) return text;
  }

  const visited = new Set();
  const deepScan = (node) => {
    if (!node || typeof node !== "object") return "";
    if (visited.has(node)) return "";
    visited.add(node);

    const preferredKeys = ["message", "error", "detail", "reason", "remarks", "description"];
    for (const key of preferredKeys) {
      const text = toText(node[key]);
      if (text) return text;
    }

    for (const value of Object.values(node)) {
      const direct = toText(value);
      if (direct && /error|invalid|missing|failed|forbidden|unauthorized|kyc|wallet|balance/i.test(direct)) {
        return direct;
      }

      if (value && typeof value === "object") {
        const nested = deepScan(value);
        if (nested) return nested;
      }
    }

    return "";
  };

  const deepMessage = deepScan(payload);
  if (deepMessage) return deepMessage;

  return "Shiprocket did not return a detailed error. Please verify pickup location, shipping address, wallet balance, and KYC status.";
};

const mapFriendlyAwbErrorMessage = (rawMessage) => {
  const text = String(rawMessage || "").trim();
  const lower = text.toLowerCase();

  if (!text) return "Failed to generate AWB from Shiprocket.";

  if (/insufficient balance|minimum required balance|recharge|wallet/.test(lower)) {
    return "Please recharge your ShipRocket wallet. The minimum required balance is Rs 100.";
  }

  if (/kyc|verification|complete your kyc/.test(lower)) {
    return "Complete KYC on Shiprocket to generate AWB. Log in to Shiprocket dashboard and retry.";
  }

  if (/missing state/.test(lower)) {
    return "Shiprocket address validation failed: state is missing in shipping address.";
  }

  if (/access forbidden|unauthorized|permission|blocked/.test(lower)) {
    return "Shiprocket account does not have permission to assign AWB right now.";
  }

  if (/validation failed|missing city|missing pincode|missing address|invalid pincode/.test(lower)) {
    return `Shiprocket address validation failed: ${text}`;
  }

  if (/shipment creation failed/.test(lower)) {
    return "Shiprocket could not create shipment. Please check pickup location, shipping address, wallet balance, and KYC status.";
  }

  return `Shiprocket AWB error: ${text}`;
};

const isShiprocketAccessError = (payload) => {
  const status = Number(payload?.status || payload?.response?.status || 0);
  const message = String(
    payload?.message || payload?.response?.message || payload?.response?.error || ""
  ).toLowerCase();

  if (status === 401 || status === 403) return true;
  return (
    message.includes("access forbidden") ||
    message.includes("unauthorized") ||
    message.includes("permission") ||
    message.includes("blocked")
  );
};

const validateShiprocketPayload = (orderDoc) => {
  const addr = orderDoc?.shippingAddress || {};
  const issues = [];
  if (!String(addr.address || "").trim()) issues.push("address");
  if (!String(addr.city || "").trim()) issues.push("city");
  if (!String(addr.state || "").trim()) issues.push("state");
  if (!String(addr.pincode || "").trim()) issues.push("pincode");
  if (!String(addr.phone || "").trim()) issues.push("phone");
  return issues;
};

const roundCurrency = (value) => Math.round(Number(value || 0) * 100) / 100;

const getShiprocketBalanceAmount = async () => {
  try {
    const result = await getShiprocketWalletBalance();
    const amount = Number(result?.balance ?? result?.balance_amount ?? result?.data?.balance_amount);
    if (!Number.isFinite(amount)) return null;
    return roundCurrency(amount);
  } catch {
    return null;
  }
};

const applyShiprocketBalanceDeduction = (order, previousBalance, currentBalance) => {
  if (!Number.isFinite(Number(previousBalance)) || !Number.isFinite(Number(currentBalance))) {
    return null;
  }

  const before = roundCurrency(previousBalance);
  const after = roundCurrency(currentBalance);
  const deduction = roundCurrency(before - after);

  order.shiprocketBalanceBefore = before;
  order.shiprocketBalanceAfter = after;

  if (deduction > 0) {
    order.shiprocketChargeAmount = deduction;
    order.shiprocketChargeCurrency = "INR";
    order.shiprocketMessage = `Deduction = Previous Balance - Current Balance: INR ${before.toFixed(2)} - INR ${after.toFixed(2)} = INR ${deduction.toFixed(2)}`;
    return deduction;
  }

  return 0;
};

const createRazorpayRefund = async ({ paymentId, amountRupee, orderId }) => {
  const razorpay = getValidatedRazorpayConfig();
  const razorpayClient = new Razorpay({
    key_id: razorpay.keyId,
    key_secret: razorpay.keySecret,
  });

  const amountPaise = Math.round(Number(amountRupee || 0) * 100);
  if (!paymentId || amountPaise <= 0) {
    const err = new Error("Invalid payment reference or refund amount");
    err.code = "INVALID_REFUND_INPUT";
    console.error("[CREATE_RAZORPAY_REFUND] Invalid input", {
      orderId: String(orderId || ""),
      paymentId,
      amountPaise,
    });
    throw err;
  }

  try {
    console.info("[CREATE_RAZORPAY_REFUND] Attempting to create refund", {
      orderId: String(orderId || ""),
      paymentId,
      amountRupee,
      amountPaise,
    });

    const refund = await razorpayClient.payments.refund(paymentId, {
      amount: amountPaise,
      speed: "normal",
      notes: {
        orderId: String(orderId || ""),
        source: "admin-cancel",
      },
    });

    console.info("[CREATE_RAZORPAY_REFUND] Refund created successfully", {
      orderId: String(orderId || ""),
      refundId: refund?.id,
      status: refund?.status,
      amount: refund?.amount,
    });

    return refund;
  } catch (err) {
    const gatewayMessage =
      err?.error?.description ||
      err?.error?.reason ||
      err?.error?.message ||
      err?.message ||
      "Razorpay refund failed";
    
    console.error("[CREATE_RAZORPAY_REFUND] Refund creation failed", {
      orderId: String(orderId || ""),
      paymentId,
      amountRupee,
      error: gatewayMessage,
      errorCode: err?.error?.code,
      errorStatus: err?.statusCode,
      stack: err?.stack,
    });

    const e = new Error(gatewayMessage);
    e.code = "RAZORPAY_REFUND_FAILED";
    e.gateway = err?.error || null;
    throw e;
  }
};

/**
 * GET SHIPPING ESTIMATE (Before Dispatch)
 */
export const getOrderShippingEstimate = async (req, res) => {
  try {
    const { orderId } = req.params;
    if (!orderId) return res.status(400).json({ message: "orderId is required" });

    const order = await Order.findById(orderId);
    if (!order) return res.status(404).json({ message: "Order not found" });

    const result = await getShiprocketCourierSelection(order);
    console.log("[SHIPPING_ESTIMATE_RESULT]", {
      orderId: order._id,
      hasPayload: !!result.payload,
      hasServiceability: !!result.serviceability,
      hasSelectedCourier: !!result.selectedCourier,
      couriersCount: result.serviceability?.couriers?.length || 0
    });
    return res.json(result);
  } catch (error) {
    console.error("[GET_SHIPPING_ESTIMATE_FAILED]", error);
    return res.status(500).json({ message: error.message || "Failed to fetch shipping estimate" });
  }
};

const creditWalletRefund = async ({ order, amount, description }) => {
  const roundedAmount = roundCurrency(amount);
  if (roundedAmount <= 0) return { amount: 0, balance: null };

  let wallet = await Wallet.findOne({ user: order.user });
  if (!wallet) {
    wallet = await Wallet.create({ user: order.user, balance: 0 });
  }

  wallet.balance = roundCurrency(Number(wallet.balance || 0) + roundedAmount);
  wallet.transactions.push({
    amount: roundedAmount,
    type: "CREDIT",
    description,
    order: order._id,
    balanceAfter: wallet.balance,
  });
  await wallet.save();

  return { amount: roundedAmount, balance: wallet.balance };
};

const resolveRazorpayPaymentForRefund = async (order) => {
  const fallback = { paymentId: null, amountRupee: 0 };
  const razorpayOrderId = String(order?.razorpayOrderId || "").trim();
  if (!razorpayOrderId) {
    console.warn("[RESOLVE_RAZORPAY_PAYMENT] No Razorpay order ID found", {
      orderId: String(order?._id || ""),
    });
    return fallback;
  }

  try {
    const razorpay = getValidatedRazorpayConfig();
    const gateway = await fetchRazorpayOrderPayments({
      keyId: razorpay.keyId,
      keySecret: razorpay.keySecret,
      orderId: razorpayOrderId,
    });

    if (!gateway.ok) {
      console.error("[RESOLVE_RAZORPAY_PAYMENT] Failed to fetch payments from Razorpay", {
        orderId: String(order?._id || ""),
        razorpayOrderId,
        status: gateway.status,
        data: gateway.data,
      });
      return fallback;
    }
    
    const payments = Array.isArray(gateway?.data?.items) ? gateway.data.items : [];
    if (!payments.length) {
      console.warn("[RESOLVE_RAZORPAY_PAYMENT] No payments found for Razorpay order", {
        orderId: String(order?._id || ""),
        razorpayOrderId,
      });
      return fallback;
    }
    
    const captured = payments.find((p) => String(p?.status || "").toLowerCase() === "captured");
    if (!captured?.id) {
      console.warn("[RESOLVE_RAZORPAY_PAYMENT] No captured payment found", {
        orderId: String(order?._id || ""),
        razorpayOrderId,
        paymentStatuses: payments.map(p => ({ id: p.id, status: p.status })),
      });
      return fallback;
    }

    console.info("[RESOLVE_RAZORPAY_PAYMENT] Successfully resolved payment", {
      orderId: String(order?._id || ""),
      paymentId: String(captured.id),
      amount: roundCurrency(Number(captured.amount || 0) / 100),
    });

    return {
      paymentId: String(captured.id),
      amountRupee: roundCurrency(Number(captured.amount || 0) / 100),
    };
  } catch (err) {
    console.error("[RESOLVE_RAZORPAY_PAYMENT] Exception during payment resolution", {
      orderId: String(order?._id || ""),
      razorpayOrderId,
      error: err?.message,
      stack: err?.stack,
    });
    return fallback;
  }
};

/**
 * MANUAL SHIPROCKET RECOVERY (Admin)
 * POST /api/payment/orders/:orderId/shiprocket/generate-awb
 * Optional body: { force: true } to regenerate even when AWB exists
 */
export const generateOrderAwb = async (req, res) => {
  try {
    const { orderId } = req.params;
    const force = Boolean(req.body?.force);

    if (!orderId) {
      return res.status(400).json({ message: "orderId is required" });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const normalizedStatus = String(order.status || "").toUpperCase() === "PENDING"
      ? "PLACED"
      : String(order.status || "").toUpperCase();
    if (!["CONFIRMED", "DISPATCHED", "DELIVERED"].includes(normalizedStatus)) {
      return res.status(409).json({
        message: "AWB can only be generated for orders that are CONFIRMED, DISPATCHED, or DELIVERED",
        code: "INVALID_AWB_SEQUENCE",
      });
    }

      // Ensure state is populated even for old orders (fixes legacy orders without state)
      if (!order.shippingAddress) {
        order.shippingAddress = {};
      }
    
      if (!String(order.shippingAddress.state || "").trim()) {
        const pincodeToState = {
          11: "Delhi", 12: "Haryana", 13: "Uttar Pradesh", 14: "Punjab", 15: "Punjab",
          16: "Chandigarh", 17: "Himachal Pradesh", 18: "Jammu and Kashmir", 19: "Punjab",
          20: "Maharashtra", 21: "Madhya Pradesh", 22: "Madhya Pradesh", 23: "Uttar Pradesh",
          24: "Uttar Pradesh", 25: "Uttar Pradesh", 26: "Uttar Pradesh", 27: "Uttar Pradesh",
          28: "Uttar Pradesh", 29: "Uttar Pradesh", 30: "Rajasthan", 31: "Rajasthan",
          32: "Rajasthan", 33: "Punjab", 34: "Rajasthan", 36: "Gujarat", 37: "Gujarat",
          38: "Gujarat", 39: "Gujarat", 40: "Maharashtra", 41: "Maharashtra", 42: "Maharashtra",
          43: "Maharashtra", 44: "Maharashtra", 45: "Madhya Pradesh", 46: "Madhya Pradesh",
          48: "Madhya Pradesh", 49: "Chhattisgarh", 50: "Telangana", 51: "Andhra Pradesh",
          52: "Andhra Pradesh", 53: "Andhra Pradesh", 56: "Karnataka", 57: "Karnataka",
          58: "Karnataka", 59: "Karnataka", 60: "Tamil Nadu", 61: "Tamil Nadu", 62: "Tamil Nadu",
          63: "Tamil Nadu", 64: "Tamil Nadu", 67: "Andhra Pradesh", 68: "Kerala",
          69: "Kerala", 70: "West Bengal", 71: "West Bengal", 72: "West Bengal",
          73: "West Bengal", 74: "West Bengal", 75: "Odisha", 76: "Odisha", 77: "Odisha",
          78: "Assam", 79: "Assam", 80: "Bihar", 81: "Bihar", 82: "Jharkhand",
          83: "Uttar Pradesh", 84: "Bihar", 85: "Jharkhand", 91: "Uttar Pradesh",
        };
      
        const pincode = String(order.shippingAddress.pincode || "").trim();
        if (pincode.length >= 2) {
          const prefix = parseInt(pincode.slice(0, 2), 10);
          order.shippingAddress.state = pincodeToState[prefix] || "Uttar Pradesh";
        } else {
          order.shippingAddress.state = "Uttar Pradesh";
        }
      
        // Save the populated state for future use
        await order.save();
      }


          const payloadIssues = validateShiprocketPayload(order);
          if (payloadIssues.length > 0) {
            return res.status(400).json({
              message: `Shiprocket validation failed: missing ${payloadIssues.join(", ")}.`,
              shiprocketError: {
                stage: "validation",
                issues: payloadIssues,
              },
            });
          }
          const shiprocketBalanceBefore = await getShiprocketBalanceAmount();
    if (order.shiprocketAwb && !force) {
      return res.json({
        message: "AWB already exists for this order",
        order,
        shiprocket: {
          shipmentId: order.shiprocketShipmentId || null,
          awb: order.shiprocketAwb || null,
          labelUrl: order.shiprocketLabelUrl || null,
          trackingUrl: order.trackingUrl || null,
          courierId: order.shiprocketCourierId || null,
          courierName: order.shiprocketCourierName || null,
          rate: order.shiprocketCourierRate ?? null,
          rating: order.shiprocketCourierRating ?? null,
          chargeableWeight: order.shiprocketChargeableWeight ?? null,
          estimatedDeliveryDays: order.shiprocketEstimatedDeliveryDays ?? null,
        },
      });
    }

    let shipmentId;
    try {
      shipmentId = await ensureShiprocketShipment(order);
      if (!shipmentId) {
        return res.status(400).json({
          message: explainShiprocketShipmentIssue(null),
        });
      }
    } catch (srErr) {
      const payload = srErr.shiprocket || srErr.response?.data || { message: srErr.message };
      return res.status(400).json({
        message: extractShiprocketErrorMessage(payload),
        shiprocketError: payload,
      });
    }

    // RE-FETCH COURIER: Force re-fetching the cheapest courier right before AWB generation.
    // This prevents old, more expensive courier IDs (saved in the DB from earlier estimations) from being used.
    try {
      const orderWithUser = await Order.findById(order._id).populate("user", "name email phone");
      const courierSelection = await getShiprocketCourierSelection(orderWithUser);
      syncShiprocketCourierSelection(order, courierSelection.selectedCourier);
      await order.save();
    } catch (err) {
      console.error("[AWB_COURIER_SYNC_FAILED]", err);
    }

    let awbRes;
    try {
      awbRes = await generateAWB(shipmentId, order.shiprocketCourierId);
    } catch (awbErr) {
      const payload = awbErr.shiprocket || awbErr.response?.data || { message: awbErr.message };
      const detail = extractShiprocketErrorMessage(payload);
      order.shiprocketMessage = mapFriendlyAwbErrorMessage(detail);
      if (/insufficient balance|minimum required balance|wallet|recharge/i.test(detail)) {
        order.shiprocketBalanceWarning = "Please recharge your ShipRocket wallet. The minimum required balance is Rs 100";
      }
      await order.save();
      return res.status(400).json({
        message: mapFriendlyAwbErrorMessage(detail),
        awbMessage: mapFriendlyAwbErrorMessage(detail),
        shiprocketError: payload,
      });
    }

    const awbCode = readAwbFromKnownKeys(awbRes);
    if (!awbCode) {
      const detail = extractShiprocketErrorMessage(awbRes);
      order.shiprocketMessage = mapFriendlyAwbErrorMessage(detail);
      if (/insufficient balance|minimum required balance|wallet|recharge/i.test(detail)) {
        order.shiprocketBalanceWarning = "Please recharge your ShipRocket wallet. The minimum required balance is Rs 100";
      }
      await order.save();
      return res.status(400).json({
        message: mapFriendlyAwbErrorMessage(detail),
        awbMessage: mapFriendlyAwbErrorMessage(detail),
        shiprocketResponse: awbRes,
      });
    }

    order.shiprocketAwb = String(awbCode);
    order.trackingUrl =
      awbRes?.tracking_url ??
      awbRes?.tracking ??
      awbRes?.data?.tracking_url ??
      awbRes?.response?.tracking_url ??
      awbRes?.response?.data?.tracking_url ??
      awbRes?.tracking_url_short ??
      `https://shiprocket.co/tracking/${encodeURIComponent(awbCode)}`;
    order.shiprocketBalanceWarning = null;

    const awbCharge = extractShiprocketCharge(awbRes);
    if (awbCharge) {
      order.shiprocketChargeAmount = awbCharge.amount;
      order.shiprocketChargeCurrency = awbCharge.currency;
    }
    if (Number(order.shiprocketChargeAmount || 0) > 0) {
      order.shiprocketMessage = `Shiprocket charge deducted: ${String(order.shiprocketChargeCurrency || "INR").toUpperCase()} ${Number(order.shiprocketChargeAmount).toFixed(2)}`;
    }

    const shiprocketBalanceAfter = await getShiprocketBalanceAmount();
    const balanceDeduction = applyShiprocketBalanceDeduction(order, shiprocketBalanceBefore, shiprocketBalanceAfter);
    if (balanceDeduction != null && balanceDeduction > 0) {
      order.shiprocketMessage = `Deduction = Previous Balance - Current Balance: INR ${Number(order.shiprocketBalanceBefore).toFixed(2)} - INR ${Number(order.shiprocketBalanceAfter).toFixed(2)} = INR ${Number(balanceDeduction).toFixed(2)}`;
    }

    const warnings = [];
    try {
      const labelRes = await generateLabel(shipmentId);
      if (labelRes?.label_url) {
        order.shiprocketLabelUrl = labelRes.label_url;
      }
    } catch (labelErr) {
      warnings.push({ stage: "label", message: labelErr.message });
    }

    try {
      await generateManifest(shipmentId);
    } catch (manifestErr) {
      warnings.push({ stage: "manifest", message: manifestErr.message });
    }

    try {
      await schedulePickup(shipmentId);
    } catch (pickupErr) {
      warnings.push({ stage: "pickup", message: pickupErr.message });
    }

    // UPDATE STATUS TO DISPATCHED
    order.status = "DISPATCHED";
    order.orderStatus = "DISPATCHED";

    await order.save();

    return res.json({
      message: "AWB generated successfully",
      order,
      shiprocket: {
        shipmentId: order.shiprocketShipmentId || null,
        awb: order.shiprocketAwb || null,
        labelUrl: order.shiprocketLabelUrl || null,
        trackingUrl: order.trackingUrl || null,
      },
      warnings,
    });
  } catch (err) {
    return res.status(500).json({ message: "Server error" });
  }
};

/**
 * UPDATE ORDER STATUS (Admin)
 * PUT /api/payment/update-status
 * Body: { orderId, status } or { orderId, [field]: value }
 * Used by admin dashboard to update order status
 */
const inferPaidAmount = (order) => {
  const ps = String(order.paymentStatus || "").toLowerCase();
  if (ps !== "paid" && ps !== "refund_pending") return 0;
  const payableAmount = roundCurrency(order.payableAmount || order.totalAmount || 0);
  const walletUsed = roundCurrency(order.walletAmount || 0);
  const onlinePaid = Boolean(String(order.razorpayPaymentId || "").trim());
  if (onlinePaid) return payableAmount;
  if (walletUsed > 0) return walletUsed;
  return 0;
};

export const cancelMyOrderPreview = async (req, res) => {
  try {
    const { orderId } = req.params;
    const userId = req.user._id;

    const order = await Order.findOne({ _id: orderId, user: userId });
    if (!order) {
      return res.status(404).json({ message: "Order not found or unauthorized" });
    }

    const currentStatus = normalizeOrderStatus(order.status);
    if (!["PLACED", "CONFIRMED", "DISPATCHED"].includes(currentStatus)) {
      return res.status(400).json({
        message: `Order cannot be cancelled in ${currentStatus} stage.`,
        code: "INVALID_CANCELLATION_STAGE",
      });
    }

    // NEW: Check for cancellation limits
    const nonCancellableItems = [];
    const activeItems = (order.items || []).filter(i => !i.isCancelled);
    if (activeItems.length > 0) {
      const pIds = activeItems.map(i => i.product?._id || i.product);
      const productListData = await Product.find({ _id: { $in: pIds } }).lean();
      const now = new Date();
      const orderDate = new Date(order.createdAt);
      const diffDays = (now - orderDate) / (1000 * 60 * 60 * 24);

      for (const item of activeItems) {
        const pData = productListData.find(p => String(p._id) === String(item.product?._id || item.product));
        if (pData && pData.cancellationLimitDays > 0 && diffDays > pData.cancellationLimitDays) {
          nonCancellableItems.push({
            productId: item.product?._id || item.product,
            productName: pData.productName,
            limitDays: pData.cancellationLimitDays,
            daysElapsed: Math.floor(diffDays)
          });
        }
      }
    }

    let canCancelFree = true;
    let shippingCharge = order.shiprocketChargeAmount || order.shiprocketCourierRate || order.shippingCharge || 0;
    let shiprocketStatus = null;

    if (currentStatus === "DISPATCHED" && order.shiprocketOrderId) {
      try {
        const srDetails = await getShiprocketOrderDetails(order.shiprocketOrderId);
        shiprocketStatus = srDetails?.status;
        canCancelFree = isShiprocketStatusRefundable(srDetails?.status_code || srDetails?.status);

        // Fallback for shipping charge if missing in DB
        if (shippingCharge <= 0 && srDetails?.shipping_charges) {
          shippingCharge = Number(srDetails.shipping_charges);
        } else if (shippingCharge <= 0 && srDetails?.order_items?.[0]?.shipping_charges) {
          shippingCharge = Number(srDetails.order_items[0].shipping_charges);
        }
      } catch (err) {
        console.error("[CANCEL_PREVIEW_SR_ERROR]", err.message);
        canCancelFree = true; 
      }
    }

    return res.json({
      canCancelFree,
      shippingCharge,
      shiprocketStatus,
      nonCancellableItems,
      isCancellable: nonCancellableItems.length === 0,
      message: nonCancellableItems.length > 0
        ? `Cancellation period expired for some items.`
        : (canCancelFree 
            ? "Cancellation is free." 
            : `Order already picked up. ₹${shippingCharge} shipping charges will be deducted.`)
    });
  } catch (err) {
    console.error("Error in cancel preview:", err);
    res.status(500).json({ message: "Server error" });
  }
};

const attemptShiprocketCancellation = async (order) => {
  const normalizedOrderId = String(order.shiprocketOrderId || "").trim();
  const normalizedShipmentId = String(order.shiprocketShipmentId || "").split(",")[0].trim();
  const normalizedAwb = String(order.shiprocketAwb || "").trim();

  if (!normalizedOrderId && !normalizedShipmentId && !normalizedAwb) {
    return { ok: true, noAction: true, message: "No Shiprocket reference found.", stage: "none" };
  }

  try {
    let cancelRes;
    let srMessage = "";

    // If AWB exists, cancel the AWB first to get immediate refund
    if (normalizedAwb) {
      try {
        cancelRes = await cancelShiprocketAwb([normalizedAwb]);
        srMessage = cancelRes?.message || "AWB cancelled successfully on Shiprocket";
      } catch (awbErr) {
        console.warn("[SHIPROCKET_AWB_CANCEL_FAILED]", awbErr.message);
        // Fallback to order cancel if AWB cancel fails
        cancelRes = await cancelShiprocketOrders([normalizedOrderId || normalizedShipmentId]);
        srMessage = cancelRes?.message || "Order cancelled on Shiprocket";
      }
    } else {
      cancelRes = await cancelShiprocketOrders([normalizedOrderId || normalizedShipmentId]);
      srMessage = cancelRes?.message || "Order cancelled on Shiprocket";
    }

    if (cancelRes?.status === 200 || cancelRes?.status_code === 200 || cancelRes?.success) {
      order.shiprocketCancelStatus = "success";
      order.shiprocketCancelError = null;
      return { ok: true, message: `Cancelled on Shiprocket: ${srMessage}`, stage: "cancel_orders" };
    } else {
      const lowerMsg = String(srMessage).toLowerCase();
      const isAlreadyShipped = lowerMsg.includes("already shipped") || lowerMsg.includes("delivered") || lowerMsg.includes("shipped");

      if (isAlreadyShipped) {
        order.shiprocketCancelStatus = "failed";
        order.shiprocketCancelError = "Already shipped/delivered on Shiprocket.";
        return { ok: false, reason: "already_shipped", message: order.shiprocketCancelError, shiprocketError: cancelRes };
      }

      const isNoRecord = lowerMsg.includes("not found") || lowerMsg.includes("does not exist") || lowerMsg.includes("already cancel");
      if (isNoRecord) {
        order.shiprocketCancelStatus = "success";
        order.shiprocketCancelError = null;
        return { ok: true, noAction: true, message: "No Shiprocket record or already cancelled.", stage: "no_record" };
      }

      order.shiprocketCancelStatus = "failed";
      order.shiprocketCancelError = srMessage;
      return { ok: false, message: srMessage, shiprocketError: cancelRes };
    }
  } catch (err) {
    const payload = err.shiprocket || err.response?.data || { message: err.message };
    order.shiprocketCancelStatus = "failed";
    order.shiprocketCancelError = extractShiprocketErrorMessage(payload);
    return { ok: false, message: order.shiprocketCancelError, shiprocketError: payload };
  }
};

/**
 * CANCEL MY ORDER (User)
 * POST /api/payment/cancel-my-order/:orderId
 * Allows a user to cancel their own order if it's not yet shipped
 */
export const cancelMyOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const userId = req.user._id;

    const order = await Order.findOne({ _id: orderId, user: userId });
    if (!order) {
      return res.status(404).json({ message: "Order not found or unauthorized" });
    }

    const previousStatus = normalizeOrderStatus(order.status);
    if (!["PLACED", "CONFIRMED", "DISPATCHED"].includes(previousStatus)) {
      return res.status(400).json({
        message: `Order cannot be cancelled in ${previousStatus} stage.`,
        code: "INVALID_CANCELLATION_STAGE",
      });
    }

    // NEW: Product-specific cancellation limit check for all active items
    const activeItems = (order.items || []).filter(i => !i.isCancelled);
    if (activeItems.length > 0) {
      const pIds = activeItems.map(i => i.product?._id || i.product);
      const productListData = await Product.find({ _id: { $in: pIds } }).lean();
      const now = new Date();
      const orderDate = new Date(order.createdAt);
      const diffDays = (now - orderDate) / (1000 * 60 * 60 * 24);

      for (const item of activeItems) {
        const pData = productListData.find(p => String(p._id) === String(item.product?._id || item.product));
        if (pData && pData.cancellationLimitDays > 0 && diffDays > pData.cancellationLimitDays) {
          return res.status(400).json({ 
            message: `Entire order cannot be cancelled. Item "${pData.productName}" is past its ${pData.cancellationLimitDays}-day cancellation window.`,
            code: "CANCELLATION_WINDOW_EXPIRED"
          });
        }
      }
    }

    // 1. Check if it's free to cancel (post-dispatch only)
    let canCancelFree = true;
    let shippingCharge = order.shiprocketChargeAmount || order.shiprocketCourierRate || order.shippingCharge || 0;
    
    if (previousStatus === "DISPATCHED" && order.shiprocketOrderId) {
      try {
        const srDetails = await getShiprocketOrderDetails(order.shiprocketOrderId);
        canCancelFree = isShiprocketStatusRefundable(srDetails?.status_code || srDetails?.status);
      } catch (err) {
        console.warn("[CANCEL_MY_ORDER_SR_STATUS_CHECK_FAILED]", err.message);
      }
    }

    const warnings = [];

    // 2. Attempt Shiprocket cancellation
    const shiprocketCancelResult = await attemptShiprocketCancellation(order);
    
    // If it's already shipped on Shiprocket and we tried to cancel, 
    // it will return ok: false, reason: 'already_shipped'.
    // If it's NOT free cancel, we allow it to proceed BUT with a penalty.
    if (!shiprocketCancelResult?.ok) {
      if (shiprocketCancelResult?.reason === "already_shipped") {
        // If it's already shipped, we allow the USER to cancel but we deduct money
        // OR if the user said "No Admin", maybe we should allow it?
        // Actually, if it's already shipped, the courier might still deliver it!
        // We should warn that "Shipment is already out".
        return res.status(409).json({
          message: "Order already handed over to courier. Please contact support or refuse delivery.",
          code: "SHIPROCKET_ALREADY_SHIPPED",
        });
      }

      return res.status(502).json({
        message: shiprocketCancelResult?.message || "Shiprocket cancellation failed",
        code: "SHIPROCKET_CANCELLATION_FAILED",
      });
    }

    // 3. Update status to CANCELLED
    order.status = "CANCELLED";
    order.orderStatus = "CANCELLED";

    // 4. Restore stock
    if (!order.stockRestoredOnCancel) {
      for (const item of order.items || []) {
        item.isCancelled = true;
        item.status = "CANCELLED";
        const productId = item?.product?._id || item?.product;
        if (productId) {
          await Product.findByIdAndUpdate(productId, {
            $inc: { stockQuantity: Number(item.quantity || 0) },
          });
        }
      }
      order.stockRestoredOnCancel = true;
    }

    if (order.items && order.items.length > 0) order.markModified('items');

    // 5. Handle Refund with Dynamic Deduction
    const paidAmount = inferPaidAmount(order);
    if (paidAmount > 0) {
      try {
        let refundAmount = paidAmount;
        if (!canCancelFree) {
          refundAmount = Math.max(0, paidAmount - shippingCharge);
          order.refundDeduction = shippingCharge;
          order.refundDeductionReason = "Shipping charges for post-pickup cancellation";
        }

        await order.save();
        const refundedOrder = await processRefundInternal(
          order,
          userId,
          null,
          req.headers,
          req.ip,
          previousStatus,
          refundAmount // Passing the reduced amount
        );

        // Sync ALL refund fields including tracking pools to prevent stale overwrite
        if (refundedOrder) {
          const refreshed = await Order.findById(order._id).lean();
          if (refreshed) {
             Object.assign(order, refreshed);
             order.isNew = false;
          }
        }
      } catch (refundErr) {
        order.paymentStatus = "refund_pending";
        order.refundStatus = "failed";
        order.refundError = refundErr.message;
      }
    } else {
      order.paymentStatus = "unpaid";
    }

    await order.save();

    res.json({
      message: "Order cancelled successfully",
      order,
      warnings
    });
  } catch (err) {
    console.error("Error cancelling order:", err);
    res.status(500).json({ message: "Server error" });
  }
};

async function getMinimumCheckoutAmountValue() {
  try {
    const doc = await Config.findOne({ key: MIN_CHECKOUT_AMOUNT_KEY }).lean();
    const value = Number(doc?.value);
    return !Number.isFinite(value) || value < 0 ? 0 : Math.round(value * 100) / 100;
  } catch (err) {
    console.error("[GET_MIN_AMOUNT_ERROR]", err);
    return 0;
  }
}

export const cancelOrderItem = async (req, res) => {
  try {
    const { orderId, productId } = req.params;
    if (!orderId || !productId) {
      return res.status(400).json({ message: "orderId and productId are required" });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const item = order.items.find(i => String(i.product) === String(productId) || String(i._id) === String(productId));
    if (!item) {
      return res.status(404).json({ message: "Item not found in order" });
    }

    if (item.isCancelled) {
      return res.status(400).json({ message: "Item is already cancelled" });
    }

    const previousStatus = normalizeOrderStatus(order.status || order.orderStatus);
    
    // STRICT BLOCK: Cannot cancel after dispatch
    if (["DISPATCHED", "DELIVERED", "CANCELLED", "RETURNED"].includes(previousStatus)) {
      return res.status(400).json({ message: `Cannot cancel item once order is ${previousStatus}` });
    }

    // 1. Mark item as cancelled
    item.isCancelled = true;
    item.status = "CANCELLED";

    // 2. Restore stock
    const pId = item.product?._id || item.product;
    if (pId) {
      await Product.findByIdAndUpdate(pId, {
        $inc: { stockQuantity: Number(item.quantity || 0) },
      });
    }

    // 3. Recalculate order totals and validate minimum amount
    const activeItems = (order.items || []).filter(i => i.isCancelled !== true);
    const activeCount = activeItems.length;
    const itemTotal = Number(item.lineTotal || 0);
    const newTotalAmount = Math.max(0, Number(order.totalAmount || 0) - itemTotal);

    if (activeCount > 0) {
      const minAmount = await getMinimumCheckoutAmountValue();
      if (newTotalAmount < minAmount) {
        // Rollback cancellation markers for error response (not yet saved to DB)
        item.isCancelled = false;
        item.status = previousStatus;
        return res.status(400).json({ 
          message: `Cannot cancel item. Remaining order total (₹${newTotalAmount.toFixed(2)}) would be below the minimum required amount of ₹${minAmount.toFixed(2)}. Consider cancelling the entire order instead.` 
        });
      }
    }

    if (activeCount === 0) {
      // If no items left, cancel the whole order
      order.status = "CANCELLED";
      order.orderStatus = "CANCELLED";
      
      try {
        await attemptShiprocketCancellation(order);
      } catch (srErr) {
        console.error(`[CANCEL_ITEM_SYNC_FAILED] Failed to cancel Shiprocket for order ${order._id}`, srErr);
      }
    }

    const oldPayable = Number(order.payableAmount || 0);

    // Update totals
    order.totalAmount = Math.max(0, Number(order.totalAmount || 0) - itemTotal);
    order.payableAmount = Math.max(0, Number(order.payableAmount || 0) - itemTotal);
    order.totalWeight = Math.max(0.01, Number(order.totalWeight || 0) - (Number(item.weight || 0.5) * Number(item.quantity || 1)));

    // 4. Partial Refund Logic (if paid)
    let refundProcessed = false;
    const ps = String(order.paymentStatus).toLowerCase();
    if ((ps === "paid" || ps === "refund_pending") && itemTotal > 0) {
      try {
        await order.save();
        const updatedOrder = await processRefundInternal(
          order,
          order.user?._id || order.user,
          req.user?._id || null,
          req.headers,
          req.ip,
          previousStatus,
          Number(item.lineTotal || 0), // 7th: customRefundAmount
          item                        // 8th: targetItem
        );
        
        // Sync to prevent stale overwrite
        if (updatedOrder) {
          refundProcessed = true;
          const refreshed = await Order.findById(order._id).lean();
          if (refreshed) {
             Object.assign(order, refreshed);
             order.isNew = false;
          }
        }
      } catch (refundErr) {
        console.error("[PARTIAL_REFUND_FAILED]", refundErr);
        order.paymentStatus = "refund_pending";
        order.refundError = refundErr.message || "Partial refund failed";
        order.refundFailureReason = refundErr.message || "Partial refund failed";
      }
    }

    await order.save();

    return res.json({
      message: "Item cancelled successfully",
      refundProcessed,
      order,
    });
  } catch (error) {
    console.error("Error cancelling order item:", error);
    return res.status(500).json({ message: error.message || "Failed to cancel item" });
  }
};

export const cancelMyOrderItem = async (req, res) => {
  try {
    const { orderId, productId } = req.params;
    console.log(`[CANCEL_ITEM_DEBUG] Request received. OrderId: ${orderId}, ProductId: ${productId}, User: ${req.user?._id}`);
    
    if (!orderId || !productId) {
      return res.status(400).json({ message: "orderId and productId are required" });
    }

    // Support both Mongoose _id and custom orderId field
    const order = await Order.findOne({ 
      $or: [
        { _id: mongoose.isValidObjectId(orderId) ? orderId : null },
        { orderId: orderId }
      ],
      user: req.user._id 
    });
    if (!order) {
      console.warn(`[CANCEL_ITEM_DEBUG] Order not found or unauthorized. OrderId: ${orderId}, User: ${req.user?._id}`);
      return res.status(404).json({ message: "Order not found or not authorized" });
    }

    let item = order.items.find(i => String(i.product) === String(productId) || String(i._id) === String(productId));
    if (!item && order.cartItems && order.cartItems.length > 0) {
      item = order.cartItems.find(i => String(i.product) === String(productId) || String(i._id) === String(productId));
    }

    if (!item) {
      console.warn(`[CANCEL_ITEM_DEBUG] Item not found in order. ProductId: ${productId}`);
      return res.status(404).json({ message: "Item not found in order" });
    }

    if (item.isCancelled) {
      return res.status(400).json({ message: "Item is already cancelled" });
    }

    // NEW: Product-specific cancellation limit check
    const productData = await Product.findById(item.product?._id || item.product).lean();
    if (productData && productData.cancellationLimitDays > 0) {
      const orderDate = new Date(order.createdAt);
      const now = new Date();
      const diffDays = (now - orderDate) / (1000 * 60 * 60 * 24);
      
      if (diffDays > productData.cancellationLimitDays) {
        return res.status(400).json({ 
          message: `Cancellation period for ${productData.productName || 'this item'} has expired (${productData.cancellationLimitDays} day limit).`,
          code: "CANCELLATION_WINDOW_EXPIRED"
        });
      }
    }

    const previousStatus = normalizeOrderStatus(order.status || order.orderStatus);

    // STRICT BLOCK: Cannot cancel after dispatch
    if (["DISPATCHED", "DELIVERED", "CANCELLED", "RETURNED"].includes(previousStatus)) {
      return res.status(400).json({ message: `Cannot cancel item once order is ${previousStatus}` });
    }

    // 1. Mark item as cancelled
    item.isCancelled = true;
    item.status = "CANCELLED";

    // 2. Restore stock
    const pId = item.product?._id || item.product;
    if (pId) {
      await Product.findByIdAndUpdate(pId, {
        $inc: { stockQuantity: Number(item.quantity || 0) },
      });
    }

    // 3. Recalculate order totals and validate minimum amount
    // Use product ID for comparison because subdocuments might not have _id
    const targetProductId = String(item.product?._id || item.product);
    const activeItems = (order.items || []).concat(order.cartItems || []).filter(i => {
      if (i.isCancelled || String(i.status).toUpperCase() === "CANCELLED") return false;
      const currentProductId = String(i.product?._id || i.product);
      return currentProductId !== targetProductId;
    });
    const activeCount = activeItems.length;
    
    const itemTotal = Number(item.lineTotal || (Number(item.price || 0) * Number(item.quantity || 1)) || 0);
    const itemSubtotal = Number(item.lineSubtotal || (itemTotal - (Number(item.gstAmount || 0))) || 0);
    const newPayableAmount = Math.max(0, Number(order.payableAmount || 0) - itemTotal);

    if (activeCount > 0) {
      const minAmount = await getMinimumCheckoutAmountValue();
      if (newPayableAmount < minAmount) {
        // Rollback cancellation markers for error response
        item.isCancelled = false;
        item.status = previousStatus;
        return res.status(400).json({ 
          message: `Cannot cancel item. Remaining order total (₹${newPayableAmount.toFixed(2)}) would be below the minimum required amount of ₹${minAmount.toFixed(2)}. Consider cancelling the entire order instead.` 
        });
      }
    }

    if (activeCount === 0) {
      order.status = "CANCELLED";
      order.orderStatus = "CANCELLED";
      
      // Notify Shiprocket if dispatched (though we block this above, keeping for safety)
      if (previousStatus === "DISPATCHED" && order.shiprocketOrderId) {
        try {
          const cancelRes = await cancelShiprocketOrders([order.shiprocketOrderId]);
          if (cancelRes?.status === 200 || cancelRes?.status_code === 200 || cancelRes?.success) {
            order.shiprocketCancelStatus = "success";
          } else {
            order.shiprocketCancelStatus = "failed";
            order.shiprocketCancelError = cancelRes?.message || "Failed to cancel order on Shiprocket";
          }
        } catch (err) {
          console.error("[CANCEL_SHIPMENT_ERROR]", err);
          order.shiprocketCancelStatus = "failed";
          order.shiprocketCancelError = err.message;
        }
      }
    }


    order.totalAmount = Math.max(0, Number(order.totalAmount || 0) - itemSubtotal);
    order.payableAmount = Math.max(0, Number(order.payableAmount || 0) - itemTotal);
    order.totalGstAmount = Math.max(0, Number(order.totalGstAmount || 0) - Number(item.gstAmount || 0));
    
    if (order.items && order.items.length > 0) order.markModified('items');
    if (order.cartItems && order.cartItems.length > 0) order.markModified('cartItems');
    order.totalWeight = Math.max(0.01, Number(order.totalWeight || 0) - (Number(item.weight || 0.5) * Number(item.quantity || 1)));

    // 4. Partial Refund Logic (if paid)
    let refundProcessed = false;
    const ps = String(order.paymentStatus).toLowerCase();
    if ((ps === "paid" || ps === "refund_pending") && itemTotal > 0) {
      try {
        // Save status before refund attempt
        await order.save();
        
        const updatedOrder = await processRefundInternal(
          order,
          req.user?._id || order.user?._id || order.user, // userId
          null, // No adminId (user is doing it)
          req.headers,
          req.ip,
          previousStatus,
          itemTotal,
          item
        );
        
        // IMPORTANT: Update local reference to prevent stale overwrite at line 2699
        if (updatedOrder) {
          refundProcessed = true;
          // Refresh the order instance from DB to get latest tracking pools
          const refreshed = await Order.findById(order._id);
          if (refreshed) {
             Object.assign(order, refreshed.toObject());
             // Ensure Mongoose knows these fields are now correct
             order.isNew = false;
          }
        }
      } catch (refundErr) {
        console.error("[PARTIAL_REFUND_USER_FAILED]", refundErr);
        order.paymentStatus = "refund_pending";
        order.refundError = refundErr.message || "Partial refund (user) failed";
        order.refundFailureReason = refundErr.message || "Partial refund (user) failed";
      }
    }

    await order.save();

    return res.json({
      message: "Item cancelled successfully",
      refundProcessed,
      order,
    });
  } catch (error) {
    console.error("Error cancelling order item (user):", error);
    return res.status(500).json({ message: error.message || "Failed to cancel item" });
  }
};

export const updateBulkOrderStatus = async (req, res) => {
  try {
    const { orderIds, status } = req.body;
    if (!Array.isArray(orderIds) || orderIds.length === 0) {
      return res.status(400).json({ message: "orderIds must be a non-empty array" });
    }
    if (!status) {
      return res.status(400).json({ message: "status is required" });
    }
    const results = {
      success: [],
      failed: [],
    };

    for (const orderId of orderIds) {
      try {
        const order = await Order.findById(orderId);
        if (!order) {
          results.failed.push({ orderId, reason: "Order not found" });
          continue;
        }

        const previousStatus = normalizeOrderStatus(order.status || order.orderStatus);
        const normalizedTarget = normalizeOrderStatus(status);
        const transition = canTransitionOrderStatus(previousStatus, normalizedTarget);

        if (!transition.ok) {
          results.failed.push({ orderId, reason: transition.message });
          continue;
        }

        // Atomic status update for all types
        order.status = normalizedTarget;
        order.orderStatus = normalizedTarget;

        // If cancelling, handle stock and refunds
        if (normalizedTarget === "CANCELLED") {
          // If DISPATCHED IN BULK CANCEL, TRIGGER SHIPROCKET CANCELLATION FIRST
          if (previousStatus === "DISPATCHED" || order.shiprocketAwb) {
             const cancelResult = await attemptShiprocketCancellation(order);
             if (!cancelResult.ok && cancelResult.reason === "already_shipped") {
                results.failed.push({ orderId, reason: "Already shipped on Shiprocket. Cannot cancel." });
                continue; 
             }
          }

          if (!order.stockRestoredOnCancel) {
            const itemsToProcess = (order.items && order.items.length > 0) ? order.items : (order.cartItems || []);
            for (const item of itemsToProcess) {
              const productId = item?.product?._id || item?.product;
              if (productId) {
                await Product.findByIdAndUpdate(productId, {
                  $inc: { stockQuantity: Number(item.quantity || 1) },
                });
              }
              item.isCancelled = true;
              item.status = "CANCELLED";
            }
            order.stockRestoredOnCancel = true;
            if (order.items && order.items.length > 0) order.markModified('items');
            if (order.cartItems && order.cartItems.length > 0) order.markModified('cartItems');
          } else {
             const itemsToProcess = (order.items && order.items.length > 0) ? order.items : (order.cartItems || []);
             for (const item of itemsToProcess) {
                item.isCancelled = true;
                item.status = "CANCELLED";
             }
             if (order.items && order.items.length > 0) order.markModified('items');
             if (order.cartItems && order.cartItems.length > 0) order.markModified('cartItems');
          }

          const paidAmount = inferPaidAmount(order);
          if (paidAmount > 0) {
            try {
              // Ensure order is saved with CANCELLED status before refund
              await order.save();
              const updatedOrder = await processRefundInternal(order, req.user?._id || null, req.user?._id || null, req.headers, req.ip, previousStatus);
              if (updatedOrder) {
                const refreshed = await Order.findById(order._id).lean();
                if (refreshed) {
                   Object.assign(order, refreshed);
                   order.isNew = false;
                }
              }
            } catch (refundErr) {
              console.error(`[BULK_CANCEL_REFUND_FAILED] Order: ${orderId}`, refundErr);
            }
          }
        } else {
          // For other statuses (CONFIRMED, DISPATCHED, etc.), just propagate to items
          if (order.items && order.items.length > 0) {
            for (const item of order.items) {
              if (!item.isCancelled && String(item.status || "").toUpperCase() !== "CANCELLED") {
                item.status = normalizedTarget;
              }
            }
            order.markModified('items');
          }
          if (order.cartItems && order.cartItems.length > 0) {
            for (const item of order.cartItems) {
              if (!item.isCancelled && String(item.status || "").toUpperCase() !== "CANCELLED") {
                item.status = normalizedTarget;
              }
            }
            order.markModified('cartItems');
          }

          // IF DISPATCHED IN BULK, TRIGGER SHIPROCKET
          if (normalizedTarget === "DISPATCHED") {
            const dispatchResult = await processShiprocketDispatch(order);
            if (!dispatchResult.ok) {
              results.failed.push({ orderId, reason: dispatchResult.message });
              // DO NOT SAVE the DISPATCHED status if it failed
              continue;
            }
            if (dispatchResult.awbError) {
               console.warn(`[BULK_DISPATCH_AWB_WARNING] Order: ${orderId}`, dispatchResult.awbError);
            }
          }
        }

        await order.save();
        results.success.push(orderId);
      } catch (err) {
        results.failed.push({ orderId, reason: err.message });
      }
    }

    return res.json({
      message: `Processed ${orderIds.length} orders`,
      results,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to update bulk status" });
  }
};

export const updateOrderStatus = async (req, res) => {
  let awbError = null;
  let shiprocketBalanceBefore = null;
  const warnings = [];

  try {
    const { orderId, ...fields } = req.body;

    if (!orderId) {
      return res.status(400).json({ message: "orderId is required" });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const previousStatus = normalizeOrderStatus(order.status || order.orderStatus);

    if (fields.status) {
      const requestedStatus = normalizeOrderStatus(fields.status);

      if (!ORDER_STATUS_ALLOWED.includes(requestedStatus)) {
        return res.status(400).json({ message: "Invalid status" });
      }

      const orderPaymentMethod = String(order.paymentMethod || "").toUpperCase();
      const hasGatewayAmount = Number(order.razorpayAmount || 0) > 0;
      const hasCapturedGatewayPayment = Boolean(String(order.razorpayPaymentId || "").trim());

      if (
        orderPaymentMethod === "ONLINE" &&
        hasGatewayAmount &&
        !hasCapturedGatewayPayment &&
        ["CONFIRMED", "DISPATCHED", "DELIVERED"].includes(requestedStatus)
      ) {
        return res.status(400).json({
          message:
            "Cannot move this order forward before payment capture. Complete Razorpay payment first or cancel the order.",
          code: "UNPAID_ONLINE_ORDER",
        });
      }

      if (requestedStatus === "DISPATCHED") {
        return res.status(400).json({
          message: "Use the Dispatch/Generate AWB button to mark as DISPATCHED. This ensures Shiprocket synchronization and AWB generation.",
          code: "USE_DISPATCH_PROCESS",
        });
      }

      const transition = canTransitionOrderStatus(previousStatus, requestedStatus, { allowSame: false });
      if (!transition.ok) {
        return res.status(409).json({
          message: transition.message,
          code: transition.code,
          fromStatus: transition.from,
          requestedStatus: transition.to,
          allowedNextStatuses: transition.allowedNext,
        });
      }

      if (requestedStatus === "CANCELLED" && previousStatus !== "CANCELLED") {
        const shiprocketCancelResult = await attemptShiprocketCancellation(order);

        if (!shiprocketCancelResult?.ok) {
          if (shiprocketCancelResult?.reason === "already_shipped") {
            return res.status(409).json({
              message:
                shiprocketCancelResult.message ||
                "Order already shipped on Shiprocket. Cancellation prevented.",
              code: "SHIPROCKET_ALREADY_SHIPPED",
              shiprocketError: shiprocketCancelResult.shiprocketError || null,
            });
          }

          return res.status(502).json({
            message: shiprocketCancelResult?.message || "Shiprocket cancellation failed",
            code: "SHIPROCKET_CANCELLATION_FAILED",
            shiprocketError: shiprocketCancelResult?.shiprocketError || null,
          });
        }

        if (shiprocketCancelResult?.message) {
          warnings.push(shiprocketCancelResult.message);
        }

        if (shiprocketCancelResult?.noAction && shiprocketCancelResult?.stage === "none") {
          warnings.push("No Shiprocket reference found. No Shiprocket cancellation action was required.");
        }

        order.status = requestedStatus;
        order.orderStatus = requestedStatus;

        if (!order.stockRestoredOnCancel) {
          for (const item of order.items || []) {
            // Mark item as cancelled
            item.isCancelled = true;
            item.status = "CANCELLED";
            
            const productId = item?.product?._id || item?.product;
            if (productId) {
              await Product.findByIdAndUpdate(productId, {
                $inc: { stockQuantity: Number(item.quantity || 0) },
              });
            }
          }
          order.stockRestoredOnCancel = true;
        } else {
          // Ensure items are marked CANCELLED
          for (const item of order.items || []) {
            item.isCancelled = true;
            item.status = "CANCELLED";
          }
        }

        // Notify Shiprocket if dispatched
        if (previousStatus === "DISPATCHED" && order.shiprocketOrderId) {
          try {
            const cancelRes = await cancelShiprocketOrders([order.shiprocketOrderId]);
            if (cancelRes?.status === 200 || cancelRes?.status_code === 200 || cancelRes?.success) {
              order.shiprocketCancelStatus = "success";
            } else {
              order.shiprocketCancelStatus = "failed";
              order.shiprocketCancelError = cancelRes?.message || "Failed to cancel order on Shiprocket";
            }
          } catch (err) {
            console.error("[CANCEL_SHIPMENT_ERROR_ADMIN]", err);
            order.shiprocketCancelStatus = "failed";
            order.shiprocketCancelError = err.message;
          }
        }

        const paidAmount = inferPaidAmount(order);
        if (paidAmount > 0) {
          // Immediately initiate refund process
          try {
            // Save cancellation state before refund
            await order.save();
            
            // Call internal refund logic
            const refundedOrder = await processRefundInternal(
              order,
              req.user?._id || null,
              req.user?._id || null,
              req.headers,
              req.ip,
              previousStatus
            );

            
            // Update order with refund info from the refunded order
            order.paymentStatus = refundedOrder.paymentStatus;
            order.refundStatus = refundedOrder.refundStatus;
            order.refundRequestedAt = refundedOrder.refundRequestedAt;
            order.refundEstimatedCompletionDate = refundedOrder.refundEstimatedCompletionDate;
            order.refundError = refundedOrder.refundError;
            order.razorpayRefundId = refundedOrder.razorpayRefundId;
            order.refundGatewayStatus = refundedOrder.refundGatewayStatus;
            order.refundCreditStatus = refundedOrder.refundCreditStatus;
            order.refundGatewayAmount = refundedOrder.refundGatewayAmount;
            order.refundAmount = refundedOrder.refundAmount;
            order.refundId = refundedOrder.refundId;
            order.refundFailureReason = refundedOrder.refundFailureReason;
            order.refundCreditedAt = refundedOrder.refundCreditedAt;
            order.walletRefunded = refundedOrder.walletRefunded;
            
            // Force save immediately to ensure state is persisted before any further processing
            await order.save();
          } catch (refundErr) {
            console.error("[UPDATE_ORDER_STATUS_REFUND] Refund failed during cancellation", {
              orderId: String(order._id),
              error: refundErr?.message,
              code: refundErr?.code,
            });
            
            order.paymentStatus = "refund_pending";
            order.refundStatus = "failed";
            order.refundCreditStatus = "none";
            const rawError = refundErr.error?.description || refundErr.message || "Refund initiation failed";
            const detailedError = rawError.toLowerCase().includes("speed is invalid") 
              ? "Instant refund not supported for this amount. Try increasing threshold to > 200 INR."
              : rawError;
            order.refundError = detailedError;
            order.refundFailureReason = detailedError;
          }
        } else {
          order.paymentStatus = "unpaid";
          order.refundStatus = "none";
          order.refundCreditStatus = "none";
          order.refundError = null;
        }
      } else {
        order.status = requestedStatus;
        order.orderStatus = requestedStatus;

        // Synchronize all active (non-cancelled) items with the new order status
        if (order.items && order.items.length > 0) {
          for (const item of order.items) {
            if (!item.isCancelled && String(item.status || "").toUpperCase() !== "CANCELLED") {
              item.status = requestedStatus;
            }
          }
          order.markModified('items');
        }
        if (order.cartItems && order.cartItems.length > 0) {
          for (const item of order.cartItems) {
            if (!item.isCancelled && String(item.status || "").toUpperCase() !== "CANCELLED") {
              item.status = requestedStatus;
            }
          }
          order.markModified('cartItems');
        }

        shiprocketBalanceBefore = requestedStatus === "DISPATCHED" ? await getShiprocketBalanceAmount() : null;
        let selectedCourier = null;
        if (requestedStatus === "DISPATCHED") {
          try {
            const orderWithUser = await Order.findById(order._id).populate("user", "name email phone");
            const courierSelection = await getShiprocketCourierSelection(orderWithUser);
            selectedCourier = courierSelection.selectedCourier;
            syncShiprocketCourierSelection(order, selectedCourier);

            if (!order.shiprocketShipmentId) {
              const srRes = await createShiprocketOrder(courierSelection.payload);
              const shipmentCharge = extractShiprocketCharge(srRes);
              const shipmentId = getShipmentIdFromShiprocketResponse(srRes);
              const shiprocketOrderId = getShiprocketOrderIdFromResponse(srRes);

              if (shipmentId) {
                order.shiprocketShipmentId = String(shipmentId);
                if (shiprocketOrderId && shiprocketOrderId !== String(order.orderId || order._id || "")) {
                  order.shiprocketOrderId = String(shiprocketOrderId);
                }
                if (shipmentCharge) {
                  order.shiprocketChargeAmount = shipmentCharge.amount;
                  order.shiprocketChargeCurrency = shipmentCharge.currency;
                  order.shiprocketMessage = `Shiprocket charge deducted: ${shipmentCharge.currency} ${shipmentCharge.amount.toFixed(2)}`;
                }
              } else {
                awbError = {
                  status: 400,
                  message: explainShiprocketShipmentIssue(srRes),
                  response: srRes,
                };
              }
            }
            
            // CRITICAL: Save IDs to DB so processShiprocketDispatch can find them when it re-fetches
            await order.save();

        if (requestedStatus === "DISPATCHED") {
          const dispatchRes = await processShiprocketDispatch(order);
          if (!dispatchRes.ok) {
            // Revert status if dispatch failed
            order.status = previousStatus;
            order.orderStatus = previousStatus;
            await order.save();
            
            return res.status(400).json({
              message: dispatchRes.message || "Dispatch failed at Shiprocket level",
              shiprocketError: dispatchRes.error || dispatchRes.awbError
            });
          }
          awbError = dispatchRes.awbError;
        }
      } catch (err) {
        return res.status(500).json({ message: err.message });
      }
    }
  }
}

    const excludedFields = ["status", "orderId", "forceCancel", "walletRefunded", "refundStatus", "paymentStatus", "refundAmount", "refundId"];
    Object.keys(fields).forEach((key) => {
      if (!excludedFields.includes(key) && order.schema.paths[key]) {
        order[key] = fields[key];
      }
    });

    await order.save();

    const json = {
      message: "Order status updated",
      order,
      warnings,
    };

    if (awbError) {
      json.awbError = awbError;
      const msg = typeof awbError === "object" && (awbError?.response?.message || awbError?.message || "");
      const code = typeof awbError === "object" && Number(awbError?.status || awbError?.response?.status || 0);

      if (msg && /insufficient balance|minimum required balance|wallet|recharge/i.test(msg)) {
        order.shiprocketBalanceWarning = "Please recharge your ShipRocket wallet. The minimum required balance is Rs 100";
        order.shiprocketMessage = order.shiprocketBalanceWarning;
        json.awbMessage = "Please recharge your ShipRocket wallet. The minimum required balance is Rs 100";
      } else if (msg && /kyc|verification|complete your kyc/i.test(msg)) {
        order.shiprocketMessage = "Complete KYC on Shiprocket to generate AWB. Log in to Shiprocket dashboard and retry DISPATCHED.";
        json.awbMessage = "Complete KYC on Shiprocket to generate AWB. Log in to Shiprocket dashboard and retry DISPATCHED.";
      } else if (
        code === 401 ||
        code === 403 ||
        (msg && /access forbidden|unauthorized|don't have permission|blocked/i.test(msg))
      ) {
        order.shiprocketMessage = "Shiprocket returned 403: account does not have permission to assign AWB.";
        json.awbMessage = "Shiprocket returned 403: account does not have permission to assign AWB.";
      }

      await order.save();
    }

    return res.json(json);
  } catch (err) {
    console.error("Error updating order status:", {
      message: err?.message,
      stack: err?.stack,
      shiprocket: err?.shiprocket || null,
      response: err?.response?.data || null,
    });

    const details = err?.shiprocket?.message || err?.response?.data?.message || err?.message || "Server error";
    return res.status(500).json({ message: details });
  }
};

/**
 * INTERNAL REFUND PROCESSING (Called from order cancellation)
 * Processes refund without requiring an HTTP response object
 * Returns the updated order object
 */
export const processRefundInternal = async (order, userId, adminId, headers, ip, previousStatus, customRefundAmount = null, targetItem = null) => {
  if (!order) {
    throw new Error("Order not found");
  }

  // Lock the order to prevent concurrent refund processing
  // If adminId is provided, we allow overriding/resetting the lock to fix stuck processes
  let lockedOrder;
  if (adminId) {
    lockedOrder = await Order.findByIdAndUpdate(
      order._id,
      { $set: { refundInProgress: true } },
      { new: true }
    );
  } else {
    lockedOrder = await Order.findOneAndUpdate(
      { _id: order._id, refundInProgress: { $ne: true } },
      { $set: { refundInProgress: true } },
      { new: true }
    );
  }

  try {
    const status = String(lockedOrder.status || "").toUpperCase();
    if (status !== "CANCELLED" && customRefundAmount === null) {
      throw {
        code: "ORDER_NOT_CANCELLED",
        message: "Only cancelled orders can be refunded.",
      };
    }

    if (lockedOrder.refundProcessed || String(lockedOrder.paymentStatus || "").toLowerCase() === "refunded") {
      lockedOrder.refundInProgress = false;
      await lockedOrder.save();
      return lockedOrder; // Already refunded
    }

    const paymentStatus = String(lockedOrder.paymentStatus || "").toLowerCase();
    if (!["refund_pending", "paid"].includes(paymentStatus)) {
      lockedOrder.refundInProgress = false;
      await lockedOrder.save();
      throw {
        code: "REFUND_NOT_ELIGIBLE",
        message: "This order is not eligible for refund.",
      };
    }

    // Deduction Logic: Deduct logistics costs if Shiprocket has already charged us (DISPATCHED or AWB generated)
    let deductionAmount = 0;
    const currentStatus = String(lockedOrder.status || "").toUpperCase();
    const prevStatus = String(previousStatus || "").toUpperCase();
    const hasAwb = Boolean(String(lockedOrder.shiprocketAwb || "").trim());

    // If it was DISPATCHED or has AWB, and is now CANCELLED or RETURNED, we deduct shipping
    if ((prevStatus === "DISPATCHED" || hasAwb) && ["RETURNED", "CANCELLED"].includes(currentStatus)) {
      // NEW: If cancellation was successful on Shiprocket, we assume no charge (Full refund for CX)
      const srCancelled = lockedOrder.shiprocketCancelStatus === "success";

      if (currentStatus === "CANCELLED" && srCancelled) {
        deductionAmount = 0;
        console.log(`[REFUND_PROCESS] Shiprocket cancellation was SUCCESS. Waiving deduction for order ${lockedOrder._id}`);
      } else {
        deductionAmount = Number(lockedOrder.shiprocketChargeAmount || lockedOrder.shiprocketCourierRate || 0);
        if (deductionAmount > 0) {
          lockedOrder.refundDeduction = deductionAmount;
          lockedOrder.refundDeductionReason = `Logistics fee deduction for ${currentStatus === "RETURNED" ? "RTO" : "Late Cancellation"}`;
        }
      }
    }

    // Calculate how much was paid via each method (Original amounts from creation)
    const originalRazorpay = Number(lockedOrder.razorpayAmount || 0);
    const originalWallet = Number(lockedOrder.walletAmount || 0);
    const totalPaid = roundCurrency(originalRazorpay + originalWallet);

    let gatewayRefundAmount = 0;
    let finalWalletRefund = 0;

    console.log(`[REFUND_PROCESS] Starting for order ${lockedOrder._id}. CustomAmount: ${customRefundAmount}, TotalPaid: ${totalPaid}`);

    // If customRefundAmount is null, we are doing a FULL cancellation refund (refund everything remaining)
    const currentTotalRefunded = roundCurrency((lockedOrder.walletAmountRefunded || 0) + (lockedOrder.razorpayAmountRefunded || 0));
    const remainingToRefund = Math.max(0, roundCurrency(totalPaid - currentTotalRefunded));

    const refundToDistribute = customRefundAmount !== null ? Number(customRefundAmount) : remainingToRefund;
    
    // --- BANK-FIRST PRIORITY LOGIC ---
    // User Requirement: Bank money must return to bank "anyhow".
    
    // --- RECENTLY UPDATED: BANK-FIRST ALLOCATION LOGIC ---
    console.log(`[REFUND_CORE_DEBUG] Order: ${lockedOrder.orderId}, RefundToDistribute: ${refundToDistribute}`);
    console.log(`[REFUND_CORE_DEBUG] Original Pool: Bank=${originalRazorpay}, Wallet=${originalWallet}`);

    // 1. Check available pools
    const currentWalletRefunded = Number(lockedOrder.walletAmountRefunded || 0);
    const remainingWalletPool = Math.max(0, roundCurrency(originalWallet - currentWalletRefunded));
    
    const currentBankRefunded = Number(lockedOrder.razorpayAmountRefunded || 0);
    const remainingBankPool = Math.max(0, roundCurrency(originalRazorpay - currentBankRefunded));

    console.log(`[REFUND_CORE_DEBUG] Remaining Pool: Bank=${remainingBankPool}, Wallet=${remainingWalletPool}`);

    // 2. Allocate to Bank First (AS PER USER REQUIREMENT)
    gatewayRefundAmount = Math.min(refundToDistribute, remainingBankPool);
    console.log(`[REFUND_CORE_DEBUG] Allocated to Bank: ${gatewayRefundAmount}`);
    
    // 3. Allocate remainder to Wallet
    finalWalletRefund = roundCurrency(refundToDistribute - gatewayRefundAmount);
    console.log(`[REFUND_CORE_DEBUG] Allocated to Wallet: ${finalWalletRefund}`);
    
    // Safety check for wallet pool
    if (finalWalletRefund > remainingWalletPool) {
        finalWalletRefund = remainingWalletPool;
    }

    console.log(`[REFUND_PROCESS] Bank-First Allocation: Total=${refundToDistribute}, BankAlloc=${gatewayRefundAmount}, WalletAlloc=${finalWalletRefund}`);

    if (deductionAmount > 0) {
      // Deduct from gateway first (to save fees), then wallet
      if (gatewayRefundAmount >= deductionAmount) {
        gatewayRefundAmount = roundCurrency(gatewayRefundAmount - deductionAmount);
      } else {
        const remainingDeduction = roundCurrency(deductionAmount - gatewayRefundAmount);
        gatewayRefundAmount = 0;
        finalWalletRefund = Math.max(0, roundCurrency(finalWalletRefund - remainingDeduction));
      }
    }

    let paymentIdForRefund = String(lockedOrder.razorpayPaymentId || "").trim();

    if (!paymentIdForRefund && (String(lockedOrder.paymentMethod || "").toUpperCase() === "ONLINE" || String(lockedOrder.paymentMethod || "").toUpperCase() === "SPLIT" || Number(lockedOrder.razorpayAmount || 0) > 0)) {
      const resolved = await resolveRazorpayPaymentForRefund(lockedOrder);
      if (resolved.paymentId) {
        paymentIdForRefund = resolved.paymentId;
        lockedOrder.razorpayPaymentId = resolved.paymentId;
      }
    }

    // Safeguard: Razorpay doesn't allow refunds < ₹1. 
    // If the allocated bank portion is too small, shift it to wallet to prevent gateway errors.
    if (gatewayRefundAmount > 0 && gatewayRefundAmount < 1) {
      console.log(`[REFUND_SAFEGUARD] Gateway amount ${gatewayRefundAmount} is less than ₹1. Shifting to wallet for order ${lockedOrder._id}`);
      finalWalletRefund = roundCurrency(finalWalletRefund + gatewayRefundAmount);
      gatewayRefundAmount = 0;
    }

    const paymentMethodUpper = String(lockedOrder.paymentMethod || "").toUpperCase();
    const shouldRefundGateway = Boolean(
      (paymentMethodUpper === "ONLINE" || paymentMethodUpper === "SPLIT" || Number(lockedOrder.razorpayAmount || 0) > 0) &&
      gatewayRefundAmount > 0
    );

    let refundedViaRazorpay = 0;
    let refundedToWallet = 0;
    let razorpayRefundId = null;

    // --- PHASE 1: WALLET REFUND ---
    if (finalWalletRefund > 0) {
      try {
        const walletCredit = await creditWalletRefund({
          order: lockedOrder,
          amount: finalWalletRefund,
          description: deductionAmount > 0 ? "Order cancelled refund (minus shipping deduction)" : "Order cancelled refund (wallet portion)",
        });
        
        refundedToWallet = walletCredit.amount;
        // Update pool immediately to prevent double-credit on retry
        lockedOrder.walletAmountRefunded = roundCurrency((lockedOrder.walletAmountRefunded || 0) + refundedToWallet);
        if (lockedOrder.walletAmountRefunded >= (lockedOrder.walletAmount || 0)) {
            lockedOrder.walletRefunded = true;
        }
        await lockedOrder.save();
      } catch (walletErr) {
        console.error("[REFUND_PROCESS] Wallet refund failed:", walletErr);
      }
    }

    // --- PHASE 2: GATEWAY (BANK) REFUND ---
    if (shouldRefundGateway) {
      if (!paymentIdForRefund) {
        throw {
          code: "MISSING_PAYMENT_REFERENCE",
          message: "Missing Razorpay payment reference for refund.",
        };
      }

      try {
        const useProductionRefundService =
          String(process.env.ENABLE_PRODUCTION_REFUND_SERVICE || "true").toLowerCase() !== "false";

        let refund = null;
        if (useProductionRefundService) {
          const productionRefund = await createRefundWithProduction({
            orderId: lockedOrder._id,
            userId: userId || lockedOrder.user,
            adminId: adminId,
            paymentId: paymentIdForRefund,
            refundAmount: gatewayRefundAmount,
            paymentMethod: "online",
            requestMetadata: { order: lockedOrder },
            userAgent: String(headers?.["user-agent"] || ""),
            ipAddress: String(ip || ""),
          });

          refund = {
            id: productionRefund?.refundId,
            status: productionRefund?.status,
            amount: Number(productionRefund?.amount || 0),
          };
        } else {
          refund = await createRazorpayRefund({
            paymentId: paymentIdForRefund,
            amountRupee: gatewayRefundAmount,
            orderId: lockedOrder._id,
          });
        }

        refundedViaRazorpay = gatewayRefundAmount;
        razorpayRefundId = String(refund?.id || "").trim() || null;
        lockedOrder.razorpayRefundId = razorpayRefundId;
        lockedOrder.refundId = razorpayRefundId || lockedOrder.refundId;
        lockedOrder.refundRequestedAt = lockedOrder.refundRequestedAt || new Date();
        lockedOrder.refundEstimatedCompletionDate = lockedOrder.refundEstimatedCompletionDate || calculateEstimatedRefundCompletionDate(lockedOrder.refundRequestedAt);
        lockedOrder.refundGatewayStatus = String(refund?.status || "processing").toLowerCase() || null;
        lockedOrder.refundGatewayAmount = roundCurrency(Number(refund?.amount || 0) / 100) || gatewayRefundAmount;
        
        // Update pool immediately
        lockedOrder.razorpayAmountRefunded = roundCurrency((lockedOrder.razorpayAmountRefunded || 0) + refundedViaRazorpay);
        
        // Clear any previous error on success
        lockedOrder.refundError = null;
        lockedOrder.refundFailureReason = null;
        
        await lockedOrder.save();
      } catch (refundErr) {
        console.error("[PROCESS_REFUND_INTERNAL] Gateway refund failed", refundErr);
        
        lockedOrder.paymentStatus = "refund_pending";
        const rawError = refundErr.error?.description || refundErr.message || "Failed to process gateway refund.";
        lockedOrder.refundError = rawError;
        lockedOrder.refundStatus = "failed";
        lockedOrder.refundFailureReason = rawError;
        lockedOrder.refundRetryCount = (lockedOrder.refundRetryCount || 0) + 1;
        lockedOrder.refundInProgress = false;
        await lockedOrder.save();
        
        if (refundedToWallet === 0) throw refundErr;
      }
    }

    lockedOrder.refundInProgress = false;
    
    if (razorpayRefundId) {
      lockedOrder.razorpayRefundId = razorpayRefundId;
      lockedOrder.refundId = razorpayRefundId;
    } else if (!lockedOrder.refundId) {
      lockedOrder.refundId = `WALLET-${String(lockedOrder._id).slice(-6)}-${Date.now()}`;
    }

    const totalAlreadyRefunded = roundCurrency((lockedOrder.walletAmountRefunded || 0) + (lockedOrder.razorpayAmountRefunded || 0));
    const isFullyRefunded = totalAlreadyRefunded >= totalPaid;
    
    // NEW: Variable to track total for this session
    const currentSessionTotalRefunded = roundCurrency(refundedToWallet + refundedViaRazorpay);

    // Make order-level refund fields cumulative for consistent UI
    lockedOrder.refundAmount = totalAlreadyRefunded;
    lockedOrder.refundWalletAmount = Number(lockedOrder.walletAmountRefunded || 0);
    lockedOrder.refundGatewayAmount = Number(lockedOrder.razorpayAmountRefunded || 0);

    if (isFullyRefunded && !gatewayRefundPending) {
      lockedOrder.refundProcessed = true;
      lockedOrder.refundAt = new Date();
      lockedOrder.paymentStatus = "refunded";
      lockedOrder.refundStatus = "completed";
      lockedOrder.refundError = null;
      lockedOrder.refundFailureReason = null;
    } else {
      // It's a partial refund
      lockedOrder.refundStatus = gatewayRefundPending ? "processing" : "partial";
      lockedOrder.refundProcessed = isFullyRefunded; 
      
      // Keep status as PAID if it's only partial, so further items can be cancelled/refunded
      if (!gatewayRefundPending) {
        lockedOrder.paymentStatus = isFullyRefunded ? "refunded" : "paid";
        lockedOrder.refundError = null;
        lockedOrder.refundFailureReason = null;
      } else {
        lockedOrder.paymentStatus = "refund_pending";
      }
    }


    // IF TARGET ITEM PROVIDED, also store refund info there
    if (targetItem) {
        const itemIdx = lockedOrder.items.findIndex(i => 
            (i._id && targetItem._id && String(i._id) === String(targetItem._id)) || 
            (i.product && targetItem.product && String(i.product) === String(targetItem.product))
        );
        
        if (itemIdx !== -1) {
            lockedOrder.items[itemIdx].refundId = lockedOrder.refundId;
            lockedOrder.items[itemIdx].refundAmount = currentSessionTotalRefunded;
            lockedOrder.items[itemIdx].refundWalletAmount = refundedToWallet;
            lockedOrder.items[itemIdx].refundGatewayAmount = refundedViaRazorpay;
            lockedOrder.items[itemIdx].refundStatus = lockedOrder.refundStatus;
            lockedOrder.items[itemIdx].refundGatewayStatus = lockedOrder.refundGatewayStatus;
            lockedOrder.items[itemIdx].refundCreditStatus = (shouldRefundGateway && !razorpayRefundId) ? "pending_credit" : "credited";
            lockedOrder.items[itemIdx].refundRequestedAt = lockedOrder.refundRequestedAt;
            lockedOrder.items[itemIdx].refundTime = new Date();
        }
    }

    await lockedOrder.save();

    console.info("[PROCESS_REFUND_INTERNAL] Refund processed successfully", {
      orderId: String(lockedOrder._id || ""),
      refundStatus: lockedOrder.refundStatus,
      refundAmount: currentSessionTotalRefunded,
      deduction: deductionAmount,
    });

    lockedOrder.refundInProgress = false;
    await lockedOrder.save();
    return lockedOrder;
  } catch (err) {
    console.error("[PROCESS_REFUND_INTERNAL_FATAL]", err);
    if (lockedOrder) {
      lockedOrder.refundInProgress = false;
      try { await lockedOrder.save(); } catch (e) {}
    }
    throw err;
  }
};

/**
 * MANUAL REFUND PROCESSING (Admin)
 * POST /api/payment/orders/:orderId/process-refund
 */
export const processOrderRefund = async (req, res) => {
  const orderId = req.params.orderId || req.body?.orderId;
  if (!orderId) {
    return res.status(400).json({ message: "orderId is required" });
  }

  // Concurrency guard: only one refund worker can hold the order lock.
  // ADMIN BYPASS: If req.user exists and is admin, we allow force-unlocking/overriding.
  const isAdmin = req.user && (req.user.role === 'admin' || req.user.role === 'superadmin');
  
  let order;
  if (isAdmin) {
    order = await Order.findByIdAndUpdate(
      orderId,
      { $set: { refundInProgress: true } },
      { new: true }
    );
  } else {
    order = await Order.findOneAndUpdate(
      { _id: orderId, refundInProgress: { $ne: true } },
      { $set: { refundInProgress: true } },
      { new: true }
    );
  }

  if (!order) {
    return res.status(409).json({
      message: "Refund is already being processed for this order.",
      code: "REFUND_IN_PROGRESS",
    });
  }

  try {
    // Allow refund if order is CANCELLED OR if it's a partial refund (PLACED/CONFIRMED with refund_pending status)
    const status = String(order.status || "").toUpperCase();
    const pStatus = String(order.paymentStatus || "").toLowerCase();
    
    if (status !== "CANCELLED" && pStatus !== "refund_pending" && pStatus !== "paid") {
      return res.status(400).json({
        message: "This order status does not allow refunds.",
        code: "ORDER_NOT_CANCELLED",
      });
    }

    // Only block if fully refunded AND no remaining bank pool
    const remainingBankCheck = roundCurrency(Math.max(0, (order.razorpayAmount || 0) - Number(order.razorpayAmountRefunded || 0)));
    if ((order.refundProcessed || String(order.paymentStatus || "").toLowerCase() === "refunded") && remainingBankCheck <= 0) {
      order.refundInProgress = false;
      await order.save();
      return res.json({
        message: "Refund already processed.",
        order,
        idempotent: true,
      });
    }

    const paymentStatus = String(order.paymentStatus || "").toLowerCase();
    if (!["refund_pending", "paid"].includes(paymentStatus)) {
      order.refundInProgress = false;
      await order.save();
      return res.status(400).json({
        message: "This order is not eligible for refund.",
        code: "REFUND_NOT_ELIGIBLE",
      });
    }

    const payableAmount = roundCurrency(order.payableAmount || order.totalAmount || 0);
    // Sequential Distribution for Full Refund: Refund whatever is REMAINING in the pools
    const remainingWalletPool = roundCurrency(Math.max(0, (order.walletAmount || 0) - Number(order.walletAmountRefunded || 0)));
    const remainingBankPool = roundCurrency(Math.max(0, (order.razorpayAmount || 0) - Number(order.razorpayAmountRefunded || 0)));

    let walletUsed = remainingWalletPool;
    let gatewayRefundAmount = remainingBankPool;

    const shouldRefundGateway = gatewayRefundAmount > 0;

    // Resolve Razorpay payment ID
    let paymentIdForRefund = String(order.razorpayPaymentId || "").trim();
    if (!paymentIdForRefund && shouldRefundGateway) {
      const resolved = await resolveRazorpayPaymentForRefund(order);
      if (resolved.paymentId) {
        paymentIdForRefund = resolved.paymentId;
        order.razorpayPaymentId = resolved.paymentId;
      }
    }

    let refundedViaRazorpay = 0;
    let refundedToWallet = 0;
    let razorpayRefundId = null;

    if (shouldRefundGateway) {
      if (!paymentIdForRefund) {
        order.paymentStatus = "refund_pending";
        order.refundError = "Missing Razorpay payment reference for refund.";
        order.refundStatus = "failed";
        order.refundCreditStatus = "none";
        order.refundFailureReason = "Missing payment reference";
        order.refundInProgress = false;
        await order.save();
        return res.status(400).json({
          message: "Missing Razorpay payment reference for refund.",
          code: "MISSING_PAYMENT_REFERENCE",
          refundStatus: "failed",
        });
      }

      try {
        const useProductionRefundService =
          String(process.env.ENABLE_PRODUCTION_REFUND_SERVICE || "true").toLowerCase() !== "false";

        let refund = null;
        if (useProductionRefundService) {
          const productionRefund = await createRefundWithProduction({
            orderId: order._id,
            userId: order.user,
            adminId: req.user?._id || null,
            paymentId: paymentIdForRefund,
            refundAmount: gatewayRefundAmount,
            paymentMethod: "online",
            requestMetadata: { order, force: req.body?.force === true },
            userAgent: String(req.headers["user-agent"] || ""),
            ipAddress: String(req.ip || ""),
          });

          refund = {
            id: productionRefund?.refundId,
            status: productionRefund?.status,
            amount: Number(productionRefund?.amount || 0),
          };
        } else {
          refund = await createRazorpayRefund({
            paymentId: paymentIdForRefund,
            amountRupee: gatewayRefundAmount,
            orderId: order._id,
          });
        }

        refundedViaRazorpay = roundCurrency(gatewayRefundAmount);
        razorpayRefundId = String(refund?.id || "").trim() || null;
        order.refundRequestedAt = order.refundRequestedAt || new Date();
        order.refundEstimatedCompletionDate = order.refundEstimatedCompletionDate || calculateEstimatedRefundCompletionDate(order.refundRequestedAt);
        order.refundGatewayStatus = String(refund?.status || "processing").toLowerCase() || null;
        order.refundGatewayAmount = roundCurrency(Number(refund?.amount || 0) / 100) || gatewayRefundAmount;
      } catch (refundErr) {
        console.error("[PROCESS_ORDER_REFUND] Refund creation failed", {
          orderId: String(order._id || ""),
          paymentId: paymentIdForRefund,
          refundAmount: gatewayRefundAmount,
          error: refundErr?.message,
          code: refundErr?.code,
          gatewayError: refundErr?.gateway,
          stack: refundErr?.stack,
        });

        order.paymentStatus = "refund_pending";
        const rawError = refundErr.error?.description || refundErr.message || "Failed to process gateway refund.";
        const detailedError = rawError.toLowerCase().includes("speed is invalid") 
          ? "Instant refund not supported for this amount. Try increasing threshold to > 200 INR."
          : rawError;
        order.refundError = detailedError;
        order.refundStatus = "failed";
        order.refundCreditStatus = "none";
        order.refundFailureReason = detailedError;
        order.refundRetryCount = (order.refundRetryCount || 0) + 1;
        order.refundInProgress = false;
        await order.save();
        return res.status(400).json({
          message: order.refundError,
          refundError: {
            code: refundErr.code,
            gateway: refundErr.gateway || null,
          },
          refundStatus: "failed",
          refundRetryCount: order.refundRetryCount,
        });
      }
    }

    if (walletUsed > 0 && !order.walletRefunded) {
      if (walletUsed > 0) {
        const walletCredit = await creditWalletRefund({
          order,
          amount: walletUsed,
          description: "Order cancelled refund (wallet portion)",
        });
        refundedToWallet = walletCredit.amount;
      }
      order.walletRefunded = true;
    } else if (walletUsed > 0 && order.walletRefunded) {
      refundedToWallet = walletUsed;
    }

    const gatewayRefundPending = shouldRefundGateway && !["processed", "completed"].includes(String(order.refundGatewayStatus || "").toLowerCase());
    const totalRefunded = roundCurrency(refundedViaRazorpay + refundedToWallet);
    if (!shouldRefundGateway && totalRefunded <= 0) {
      order.paymentStatus = "refund_pending";
      order.refundError = "No refundable amount found.";
      order.refundStatus = "failed";
      order.refundCreditStatus = "none";
      order.refundFailureReason = "No refundable amount";
      order.refundInProgress = false;
      await order.save();
      return res.status(400).json({
        message: "No refundable amount found.",
        code: "NO_REFUNDABLE_AMOUNT",
        refundStatus: "failed",
      });
    }

    order.refundAmount = totalRefunded;
    order.refundRetryCount = (order.refundRetryCount || 0) + 1;
    order.refundInProgress = false;
    if (razorpayRefundId) {
      order.razorpayRefundId = razorpayRefundId;
      order.refundId = razorpayRefundId;
    } else if (!order.refundId) {
      order.refundId = `WALLET-${String(order._id).slice(-6)}-${Date.now()}`;
    }

    if (gatewayRefundPending) {
      order.refundProcessed = false;
      order.paymentStatus = "refund_pending";
      order.refundStatus = "processing";
      order.refundError = null;
      order.refundFailureReason = null;
    } else {
      order.refundProcessed = true;
      order.refundAt = new Date();
      order.paymentStatus = "refunded";
      order.refundError = null;
      order.refundStatus = "completed";
      order.refundFailureReason = null;
      order.refundGatewayStatus = "processed";
      order.refundGatewayUpdatedAt = order.refundAt;

      // Update tracking pools for the full refund
      order.walletAmountRefunded = roundCurrency((order.walletAmountRefunded || 0) + refundedToWallet);
      order.razorpayAmountRefunded = roundCurrency((order.razorpayAmountRefunded || 0) + refundedViaRazorpay);
      order.refundWalletAmount = refundedToWallet;
      order.refundGatewayAmount = refundedViaRazorpay;
    }

    await order.save();

    return res.json({
      message: "Refund processed successfully.",
      order,
    });
  } catch (err) {
    order.refundInProgress = false;
    await order.save();
    return res.status(500).json({
      message: err?.message || "Failed to process refund",
      code: "PROCESS_REFUND_FAILED",
    });
  }
};

/**
 * RETRY SHIPROCKET CANCELLATION (Admin)
 * POST /api/payment/orders/:orderId/retry-shiprocket-cancel
 */
export const retryShiprocketCancel = async (req, res) => {
  try {
    const { orderId } = req.params;
    if (!orderId) {
      return res.status(400).json({ message: "orderId is required" });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    if (String(order.status || "").toUpperCase() !== "CANCELLED") {
      return res.status(400).json({
        message: "Shiprocket cancellation retry is allowed only for cancelled orders.",
      });
    }

    const result = await attemptShiprocketCancellation(order);
    await order.save();

    return res.json({
      message: result.message,
      ok: result.ok,
      order,
      shiprocketError: result.shiprocketError || null,
    });
  } catch (err) {
    return res.status(500).json({
      message: err?.message || "Failed to retry Shiprocket cancellation",
    });
  }
};

/**
 * GET RAZORPAY PAYMENT DETAILS (Admin)
 * GET /api/payment/orders/:orderId/razorpay-details
 */
export const getRazorpayPaymentDetails = async (req, res) => {
  const orderId = req.params.orderId;
  if (!orderId) {
    return res.status(400).json({ message: "orderId is required" });
  }

  try {
    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const config = await getValidatedRazorpayConfig();
    if (!config.keyId || !config.keySecret) {
      return res.status(503).json({
        message: "Razorpay credentials not configured",
        details: null,
      });
    }

    const details = {
      orderId: order._id,
      razorpayOrderId: order.razorpayOrderId || null,
      razorpayPaymentId: order.razorpayPaymentId || null,
      razorpayRefundId: order.razorpayRefundId || order.refundId || null,
      paymentMethod: order.paymentMethod || null,
      paymentStatus: order.paymentStatus || null,
      refundStatus: order.refundStatus || null,
      refundGatewayStatus: order.refundGatewayStatus || null,
      refundCreditStatus: order.refundCreditStatus || "none",
      // --- INVESTIGATION FIELDS ---
      razorpayAmount: order.razorpayAmount,
      walletAmount: order.walletAmount,
      razorpayAmountRefunded: order.razorpayAmountRefunded || 0,
      walletAmountRefunded: order.walletAmountRefunded || 0,
      refundError: order.refundError || null,
      refundAt: order.refundAt || null,
      items: (order.items || []).map(i => ({
        name: i.productName || i.name,
        isCancelled: i.isCancelled,
        refundAmount: i.refundAmount,
        razorpayAmountRefunded: i.razorpayAmountRefunded,
        walletAmountRefunded: i.walletAmountRefunded
      })),
      refundCreditedAt: order.refundCreditedAt || null,
      payment: null,
      refunds: [],
      refundDetails: null,
      settlement: null,
    };

    // Fetch payment details from Razorpay
    if (order.razorpayPaymentId) {
      const paymentRes = await fetchRazorpayPayment({
        keyId: config.keyId,
        keySecret: config.keySecret,
        paymentId: order.razorpayPaymentId,
      });

      if (paymentRes.ok && paymentRes.data) {
        details.payment = {
          id: paymentRes.data.id,
          amount: paymentRes.data.amount ? Number(paymentRes.data.amount) / 100 : 0,
          currency: paymentRes.data.currency || "INR",
          status: paymentRes.data.status || "unknown",
          method: paymentRes.data.method || null,
          description: paymentRes.data.description || null,
          email: paymentRes.data.email || null,
          contact: paymentRes.data.contact || null,
          fee: paymentRes.data.fee ? Number(paymentRes.data.fee) / 100 : 0,
          tax: paymentRes.data.tax ? Number(paymentRes.data.tax) / 100 : 0,
          base_amount: paymentRes.data.base_amount ? Number(paymentRes.data.base_amount) / 100 : 0,
          acquirer_data: paymentRes.data.acquirer_data || null,
          vpa: paymentRes.data.vpa || null,
          international: paymentRes.data.international || false,
          amount_refunded: paymentRes.data.amount_refunded ? Number(paymentRes.data.amount_refunded) / 100 : 0,
          refund_status: paymentRes.data.refund_status || null,
          captured: paymentRes.data.captured || false,
          description: paymentRes.data.description || null,
          card_id: paymentRes.data.card_id || null,
          bank: paymentRes.data.bank || null,
          wallet: paymentRes.data.wallet || null,
          vpa: paymentRes.data.vpa || null,
          notes: paymentRes.data.notes || {},
          fee: paymentRes.data.fee ? Number(paymentRes.data.fee) / 100 : 0,
          tax: paymentRes.data.tax ? Number(paymentRes.data.tax) / 100 : 0,
          created_at: paymentRes.data.created_at ? new Date(Number(paymentRes.data.created_at) * 1000) : null,
        };
      }
    }

    // Fetch refunds for this payment
    if (order.razorpayPaymentId) {
      const refundsRes = await fetchRazorpayPaymentRefunds({
        keyId: config.keyId,
        keySecret: config.keySecret,
        paymentId: order.razorpayPaymentId,
      });

      if (refundsRes.ok && refundsRes.data && refundsRes.data.items) {
        details.refunds = refundsRes.data.items.map((refund) => ({
          id: refund.id,
          amount: refund.amount ? Number(refund.amount) / 100 : 0,
          currency: refund.currency || "INR",
          status: refund.status || "unknown",
          notes: refund.notes || {},
          receipt: refund.receipt || null,
          created_at: refund.created_at ? new Date(Number(refund.created_at) * 1000) : null,
          speed_processed: refund.speed_processed || false,
          speed_requested: refund.speed_requested || false,
          batched_at: refund.batched_at ? new Date(Number(refund.batched_at) * 1000) : null,
          batch_id: refund.batch_id || null,
          failure_reason: refund.failure_reason || null,
          receipt: refund.receipt || null,
        }));
      }
    }

    // Fetch specific refund details if refund ID exists
    if (order.razorpayRefundId || order.refundId) {
      const refundId = order.razorpayRefundId || order.refundId;
      const refundRes = await fetchRazorpayRefund({
        keyId: config.keyId,
        keySecret: config.keySecret,
        refundId,
      });

      if (refundRes.ok && refundRes.data) {
        details.refundDetails = {
          id: refundRes.data.id,
          payment_id: refundRes.data.payment_id,
          amount: refundRes.data.amount ? Number(refundRes.data.amount) / 100 : 0,
          currency: refundRes.data.currency || "INR",
          status: refundRes.data.status || "unknown",
          speed: refundRes.data.speed || "normal",
          notes: refundRes.data.notes || {},
          receipt: refundRes.data.receipt || null,
          created_at: refundRes.data.created_at ? new Date(Number(refundRes.data.created_at) * 1000) : null,
          batched_at: refundRes.data.batched_at ? new Date(Number(refundRes.data.batched_at) * 1000) : null,
          batch_id: refundRes.data.batch_id || null,
          failure_reason: refundRes.data.failure_reason || null,
          speed_processed: refundRes.data.speed_processed || false,
          speed_requested: refundRes.data.speed_requested || false,
          acquirer_data: refundRes.data.acquirer_data || null,
        };
      }
    }

    res.json(details);
  } catch (err) {
    console.error("Error fetching Razorpay details:", err);
    return res.status(500).json({
      message: err?.message || "Failed to fetch Razorpay payment details",
      details: null,
    });
  }
};
