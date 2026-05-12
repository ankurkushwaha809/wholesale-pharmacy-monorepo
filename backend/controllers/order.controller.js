import Cart from "../model/Cart.js";
import Order from "../models/order.model.js";
import Product from "../model/Product.js";
import User from "../model/User.js";
import Wallet from "../model/Wallet.js";
import { getRefundPolicyDays } from "../routes/config.routes.js";
import {
  createShiprocketOrder,
  extractShiprocketAwbCode,
  extractShiprocketShipmentId,
  extractShiprocketTrackingStatus,
  generateAWB,
  generateLabel,
  generateManifest,
  mapOrderToShiprocketPayload,
  normalizeShiprocketStatus,
  parseShiprocketWebhookPayload,
  schedulePickup,
  getShiprocketCourierSelection,
  getShiprocketServiceability,
  getShiprocketToken,
  trackShipment,
  cancelShiprocketOrders,
} from "../services/shiprocket.service.js";
import { calculateLinePricing } from "../utils/pricing.js";
import {
  ORDER_STATUS_ALLOWED,
  canTransitionOrderStatus,
  normalizeOrderStatus,
} from "../utils/orderStatusFlow.js";
import { syncRazorpayRefundTracking, syncRazorpayPaymentDetails } from "../utils/razorpayRefundTracking.js";

const FALLBACK_ITEM_WEIGHT_KG = 0.2;

const resolveItemWeight = (weight) => {
  const numeric = Number(weight);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.round(numeric * 100) / 100;
  }
  return FALLBACK_ITEM_WEIGHT_KG;
};

const roundWeight = (weight) => Math.round(Number(weight || 0) * 100) / 100;

const toTrackingUrl = (awb, trackingUrl) => {
  if (!awb) return null;
  const safe = `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`;
  if (!trackingUrl) return safe;
  if (trackingUrl.includes("track.shiprocket.in")) return safe;
  if (trackingUrl.includes("shiprocket.in/shipment-tracking")) return safe;
  return trackingUrl;
};

const syncShiprocketFields = (order, { shipmentId, awbCode, courierName, trackingUrl, status }) => {
  const normalizedStatus = normalizeShiprocketStatus(status);

  if (shipmentId != null) {
    const value = String(shipmentId).trim();
    if (value) {
      order.shiprocketShipmentId = value;
      order.shipmentId = value;
    }
  }

  if (awbCode != null) {
    const value = String(awbCode).trim();
    if (value) {
      order.shiprocketAwb = value;
      order.awbCode = value;
      order.trackingUrl = toTrackingUrl(value, trackingUrl || order.trackingUrl);
    }
  }

  if (courierName != null) {
    const value = String(courierName).trim();
    if (value) {
      order.courierName = value;
    }
  }

  if (normalizedStatus) {
    const transition = canTransitionOrderStatus(order.status || order.orderStatus, normalizedStatus);
    if (transition.ok) {
      order.status = normalizedStatus;
      order.orderStatus = normalizedStatus;
    }
  }

  if (!order.orderId && order._id) {
    order.orderId = order._id.toString();
  }

  if (!order.customerName) {
    order.customerName = String(order.user?.name || order.userId?.name || "Customer").trim() || "Customer";
  }

  if (!order.address) {
    order.address = String(order.shippingAddress?.address || order.shippingAddress?.shopName || "").trim();
  }

  if (!order.pincode) {
    order.pincode = String(order.shippingAddress?.pincode || "").trim();
  }

  if (!order.paymentMode) {
    order.paymentMode = String(order.paymentMethod || "COD").toUpperCase() === "ONLINE" ? "Prepaid" : "COD";
  }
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
    order.courierName = courierName;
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

const getDispatchWarnings = async (shipmentId) => {
  const warnings = [];

  try {
    await generateManifest(shipmentId);
  } catch (error) {
    warnings.push({ stage: "manifest", message: error.message });
  }

  try {
    await schedulePickup(shipmentId);
  } catch (error) {
    warnings.push({ stage: "pickup", message: error.message });
  }

  return warnings;
};

/**
 * PLACE ORDER
 * POST /api/orders
 */
export const placeOrder = async (req, res) => {
  try {
    const { shippingAddress, notes } = req.body;

    const cart = await Cart.findOne({ user: req.user._id }).populate(
      "items.product",
    );

    if (!cart || cart.items.length === 0)
      return res.status(400).json({ message: "Cart is empty" });

    let totalAmount = 0;
    let totalGstAmount = 0;

    const orderItems = [];

    for (const item of cart.items) {
      const product = item.product;

      if (!product || !product.isActive)
        return res.status(400).json({
          message: `Product not available`,
        });

      if (product.stockQuantity < item.quantity)
        return res.status(400).json({
          message: `Insufficient stock for ${product.productName}`,
        });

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

    const payableAmount = Math.round((totalAmount + totalGstAmount) * 100) / 100;
    const totalWeightRaw = orderItems.reduce((total, item) => {
      const itemWeight = resolveItemWeight(item.weight);
      return total + itemWeight * Number(item.quantity || 1);
    }, 0);
    const totalWeight = Math.max(0.01, roundWeight(totalWeightRaw));

    // retailer who is ordering
    const user = await User.findById(req.user._id);

    // 1. Atomic Stock Deduction with Rollback
    const succeededStockDeductions = [];
    try {
      for (const item of cart.items) {
        const product = item.product;
        const qty = Number(item.quantity || 1);

        const updated = await Product.findOneAndUpdate(
          { _id: product._id, stockQuantity: { $gte: qty } },
          { $inc: { stockQuantity: -qty } },
          { new: true }
        );

        if (!updated) {
          throw new Error(product.productName || "Product");
        }
        succeededStockDeductions.push({ id: product._id, qty });
      }
    } catch (stockError) {
      // Rollback any stock already deducted
      for (const s of succeededStockDeductions) {
        await Product.findByIdAndUpdate(s.id, { $inc: { stockQuantity: s.qty } });
      }
      return res.status(400).json({
        message: `Insufficient stock for ${stockError.message}. Please update your cart.`,
      });
    }

    // 2. Create Order
    let order;
    try {
      order = await Order.create({
        user: req.user._id,
        createdBy: req.user.createdBy || null,
        items: orderItems,
        customerName: String(req.user.name || "Customer").trim() || "Customer",
        address: String(shippingAddress?.address || shippingAddress?.shopName || "").trim(),
        pincode: String(shippingAddress?.pincode || "").trim(),
        paymentMode: "COD",
        orderStatus: "PLACED",
        status: "PLACED",
        paymentStatus: "unpaid",
        totalAmount,
        totalGstAmount,
        payableAmount,
        totalWeight,
        cartItems: orderItems.map((item) => ({
          product: item.product,
          quantity: item.quantity,
          weight: item.weight,
        })),
        shippingAddress,
        notes,
      });
    } catch (orderError) {
      // Rollback ALL stock deductions if order creation fails
      for (const s of succeededStockDeductions) {
        await Product.findByIdAndUpdate(s.id, { $inc: { stockQuantity: s.qty } });
      }
      throw orderError;
    }

    // 3. Clear cart
    cart.items = [];
    await cart.save();

    res.status(201).json({
      message: "Order placed successfully",
      order,
    });
  } catch (err) {
    console.error("[Order] Placement failure:", err);
    res.status(500).json({ message: "Server error during order placement" });
  }
};

export const checkServiceability = async (req, res) => {
  try {
    const { pincode } = req.params;
    const { weight = 0.5 } = req.query;
    
    const serviceability = await getShiprocketServiceability({
      pickupPincode: process.env.SHIPROCKET_PICKUP_PINCODE || "110001",
      deliveryPincode: pincode,
      weight,
      cod: true
    });
    
    res.json(serviceability);
  } catch (err) {
    res.status(400).json({ message: err.message || "Failed to check serviceability" });
  }
};

/**
 * MY ORDERS (Retailer)
 * GET /api/orders/my
 */
export const getMyOrders = async (req, res) => {
  try {
    const refundPolicyDays = await getRefundPolicyDays();
    // Pagination params
    const limit = Math.max(1, Math.min(Number(req.query.limit) || 100, 1000));
    const skip = Math.max(0, Number(req.query.skip) || 0);

    // Get total count for pagination (exclude PENDING_PAYMENT and unpaid ONLINE orders in PLACED status)
    const query = { 
      user: req.user._id,
      status: { $ne: "PENDING_PAYMENT" },
      $or: [
        { paymentMethod: "COD" },
        { paymentStatus: { $in: ["paid", "refund_pending", "refunded"] } },
        { status: { $ne: "PLACED" } }
      ]
    };
    const total = await Order.countDocuments(query);
    const orders = await Order.find(query)
      .populate('items.product', 'productName price mrp productImages image images thumbnail')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    await Promise.all(
      orders.map(async (order) => {
        const needsSync = Boolean(order?.razorpayRefundId || order?.refundId) &&
          ["pending", "processing", "failed"].includes(String(order?.refundStatus || "").toLowerCase());
        if (!needsSync) return null;
        return syncRazorpayRefundTracking(order).catch(() => null);
      })
    );

    const sanitized = orders.map((o) => {
      const awb = o.shiprocketAwb || null;
      const trackingUrl = toTrackingUrl(awb, o.trackingUrl);
      const status = normalizeOrderStatus(o.status);

      // Calculate refund window info
      const orderDate = new Date(o.createdAt);
      const refundDeadline = new Date(orderDate);
      refundDeadline.setDate(refundDeadline.getDate() + refundPolicyDays);

      const now = new Date();
      const daysRemaining = Math.ceil((refundDeadline - now) / (1000 * 60 * 60 * 24));
      const refundWindowActive = daysRemaining > 0;

      // Convert Mongoose document to plain object
      const orderObj = o.toObject ? o.toObject() : o;

      return {
        ...orderObj,
        status,
        orderStatus: status,
        shiprocketAwb: awb,
        trackingUrl,
        refundDeadline,
        refundWindowDays: refundPolicyDays,
        daysRemainingForRefund: Math.max(0, daysRemaining),
        refundWindowActive,
        refundRequestedAt: o.refundRequestedAt || null,
        refundGatewayStatus: o.refundGatewayStatus || null,
        refundGatewayAmount: Number(o.refundGatewayAmount || 0),
        refundGatewayUpdatedAt: o.refundGatewayUpdatedAt || null,
        refundCreditStatus: o.refundCreditStatus || "none",
        refundCreditedAt: o.refundCreditedAt || null,
        walletRefunded: o.walletRefunded || false,
        refundExpectedCreditStartDate: o.refundExpectedCreditStartDate || null,
        refundExpectedCreditEndDate: o.refundExpectedCreditEndDate || null,
        refundEstimatedCompletionDate: o.refundEstimatedCompletionDate || null,
      };
    });
    res.json({ total, orders: sanitized });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

/**
 * ALL ORDERS (Admin)
 * GET /api/orders/all
 */
export const getAllOrders = async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("user", "name phone role")
      .sort({ createdAt: -1 });

    await Promise.all(
      orders.map(async (order) => {
        const needsSync = Boolean(order?.razorpayRefundId || order?.refundId) &&
          ["pending", "processing", "failed"].includes(String(order?.refundStatus || "").toLowerCase());
        if (!needsSync) return null;
        return syncRazorpayRefundTracking(order).catch(() => null);
      })
    );

    res.json(orders);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

/**
 * GET ORDER TRACKING (My order – live status + Shiprocket scan history)
 * GET /api/orders/:orderId/tracking
 */
export const getOrderTracking = async (req, res) => {
  try {
    const refundPolicyDays = await getRefundPolicyDays();
    const order = await Order.findById(req.params.orderId);
    if (!order) return res.status(404).json({ message: "Order not found" });
    if (order.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Not your order" });
    }

    let tracking = null;
    if (order.shiprocketAwb) {
      try {
        tracking = await trackShipment(order.shiprocketAwb);
      } catch (err) {}
    } else if (order.shiprocketOrderId) {
      try {
        tracking = await trackShipmentByOrderId(order.shiprocketOrderId);
        // Handle multi-shipment response if needed
        if (tracking && !tracking.tracking_data && Object.keys(tracking).length > 0) {
          tracking = tracking[Object.keys(tracking)[0]];
        }
      } catch (err) {}
    }

    if (tracking) {
      try {
        const trackingStatus = extractShiprocketTrackingStatus(tracking);
        const normalizedStatus = normalizeShiprocketStatus(trackingStatus);
        const transition = canTransitionOrderStatus(order.status || order.orderStatus, normalizedStatus);
        if (normalizedStatus && transition.ok && normalizedStatus !== order.status) {
          order.status = normalizedStatus;
          order.orderStatus = normalizedStatus;
          await order.save();
        }
      } catch (err) {}
    }

    if (Boolean(order?.razorpayRefundId || order?.refundId) && ["pending", "processing", "failed"].includes(String(order?.refundStatus || "").toLowerCase())) {
      await syncRazorpayRefundTracking(order).catch(() => null);
    }

    if (order.paymentMethod === "ONLINE" && (!order.razorpayBank || !order.razorpayVpa)) {
      await syncRazorpayPaymentDetails(order).catch(() => null);
    }

    // --- SELF-HEALING: Wallet Refund Status Check ---
    // If wallet portion is supposedly not refunded but money is already back in wallet, fix it.
    if (Number(order.walletAmount || 0) > 0 && !order.walletRefunded && order.status === "CANCELLED") {
      try {
        const wallet = await Wallet.findOne({ user: order.user });
        if (wallet) {
          const hasRefundTx = wallet.transactions.some(tx => 
            String(tx.order || "") === String(order._id) && tx.type === "CREDIT" && 
            (String(tx.description || "").toLowerCase().includes("refund") || String(tx.description || "").toLowerCase().includes("cancel"))
          );
          if (hasRefundTx) {
            order.walletRefunded = true;
            await order.save();
          }
        }
      } catch (err) {
        console.error("[SELF_HEAL_WALLET] Failed to check wallet transactions", err);
      }
    }
    
    // Calculate refund window info
    const orderDate = new Date(order.createdAt);
    const refundDeadline = new Date(orderDate);
    refundDeadline.setDate(refundDeadline.getDate() + refundPolicyDays);
    const now = new Date();
    const daysRemaining = Math.ceil((refundDeadline - now) / (1000 * 60 * 60 * 24));
    const refundWindowActive = daysRemaining > 0;

    const shipmentTrack = tracking?.tracking_data?.shipment_track?.[0];

    // Fetch live Razorpay refund data if applicable
    let razorpayRefundData = null;
    if (order.razorpayRefundId || order.refundId) {
      try {
        const syncRes = await syncRazorpayRefundTracking(order, { force: true }).catch(() => null);
        if (syncRes && syncRes.gatewayRefund) {
          razorpayRefundData = syncRes.gatewayRefund;
        }
      } catch (err) {
        console.error("[REFUND_SYNC_TRACKING] Failed to sync live data", err);
      }
    }

    res.json({
      order: {
        _id: order._id,
        status: normalizeOrderStatus(order.status),
        trackingUrl: toTrackingUrl(order.shiprocketAwb || shipmentTrack?.awb_code, order.trackingUrl),
        trackingNumber: order.shiprocketAwb || shipmentTrack?.awb_code || null,
        shiprocketCourierId: order.shiprocketCourierId || shipmentTrack?.courier_id || null,
        shiprocketCourierName: order.shiprocketCourierName || shipmentTrack?.courier_name || null,
        shiprocketCourierRate: Number.isFinite(Number(order.shiprocketCourierRate)) ? Number(order.shiprocketCourierRate) : null,
        shiprocketCourierRating: Number.isFinite(Number(order.shiprocketCourierRating)) ? Number(order.shiprocketCourierRating) : null,
        shiprocketChargeableWeight: Number.isFinite(Number(order.shiprocketChargeableWeight)) ? Number(order.shiprocketChargeableWeight) : null,
        shiprocketEstimatedDeliveryDays: Number.isFinite(Number(order.shiprocketEstimatedDeliveryDays)) ? Number(order.shiprocketEstimatedDeliveryDays) : null,
        edd: shipmentTrack?.edd || null,
        pickup_date: shipmentTrack?.pickup_date || null,
        delivered_date: shipmentTrack?.delivered_date || null,
        createdAt: order.createdAt,
        items: order.items,
        shippingAddress: order.shippingAddress,
        payableAmount: order.payableAmount,
        walletAmount: order.walletAmount || 0,
        razorpayAmount: order.razorpayAmount || 0,
        paymentMethod: order.paymentMethod || "COD",
        razorpayBank: order.razorpayBank || null,
        razorpayVpa: order.razorpayVpa || null,
        refundDeadline,
        refundWindowDays: refundPolicyDays,
        daysRemainingForRefund: Math.max(0, daysRemaining),
        refundWindowActive,
        refundStatus: order.refundStatus || "none",
        refundRequestedAt: order.refundRequestedAt || null,
        refundGatewayStatus: order.refundGatewayStatus || null,
        refundGatewayAmount: Number(order.refundGatewayAmount || 0),
        refundGatewayUpdatedAt: order.refundGatewayUpdatedAt || null,
        refundCreditStatus: order.refundCreditStatus || "none",
        refundCreditedAt: order.refundCreditedAt || null,
        walletRefunded: order.walletRefunded || false,
        refundExpectedCreditStartDate: order.refundExpectedCreditStartDate || null,
        refundExpectedCreditEndDate: order.refundExpectedCreditEndDate || null,
        refundEstimatedCompletionDate: order.refundEstimatedCompletionDate || null,
        refundFailureReason: order.refundFailureReason || null,
      },
      tracking,
      razorpayRefund: razorpayRefundData,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

/**
 * UPDATE ORDER STATUS (Admin)
 * PUT /api/orders/:orderId/status
 */
export const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const normalized = normalizeOrderStatus(status);
    if (!ORDER_STATUS_ALLOWED.includes(normalized)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const order = await Order.findById(req.params.orderId);
    if (!order) return res.status(404).json({ message: "Order not found" });

    const previousStatus = normalizeOrderStatus(order.status);
    const orderPaymentMethod = String(order.paymentMethod || "").toUpperCase();
    const hasGatewayAmount = Number(order.razorpayAmount || 0) > 0;
    const hasCapturedGatewayPayment = Boolean(String(order.razorpayPaymentId || "").trim());

    if (
      orderPaymentMethod === "ONLINE" &&
      hasGatewayAmount &&
      !hasCapturedGatewayPayment &&
      ["CONFIRMED", "DISPATCHED", "DELIVERED"].includes(normalized)
    ) {
      return res.status(400).json({
        message:
          "Cannot move order forward before payment capture. Complete Razorpay payment first or cancel the order.",
        code: "UNPAID_ONLINE_ORDER",
      });
    }

    const transition = canTransitionOrderStatus(previousStatus, normalized);
    if (!transition.ok) {
      return res.status(409).json({
        message: transition.message,
        code: transition.code,
        fromStatus: transition.from,
        requestedStatus: transition.to,
        allowedNextStatuses: transition.allowedNext,
      });
    }

    if (normalized === "DISPATCHED") {
      return res.status(400).json({
        message: "Use dispatch API to mark DISPATCHED so Shiprocket is charged and AWB is generated",
        code: "USE_DISPATCH_ENDPOINT",
      });
    }

    order.status = normalized;
    order.orderStatus = normalized;

    if (normalized === "CANCELLED") {
      const isActuallyPaid = String(order.paymentStatus || "").toLowerCase() === "paid";
      order.paymentStatus = isActuallyPaid ? "refund_pending" : "unpaid";
    }

    await order.save();

    if (normalized === "DELIVERED") {
      processOrderCommission(order).catch(err => console.error("Commission trigger failed:", err));
    }

    res.json({
      message: "Order status updated",
      order,
    });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

/**
 * STEP 1 of 2-step dispatch:
 * Creates Shiprocket order, fetches exact assigned courier + rate.
 * Does NOT generate AWB, does NOT deduct money.
 * Returns exact shipping cost to admin for confirmation.
 */
export const prepareDispatch = async (req, res) => {
  try {
    const targetOrderId = req.params.orderId;
    if (!targetOrderId) return res.status(400).json({ message: "orderId is required" });

    const order = await Order.findById(targetOrderId).populate("user", "name email phone");
    if (!order) return res.status(404).json({ message: "Order not found" });

    const currentStatus = normalizeOrderStatus(order.status);
    if (!["CONFIRMED", "DISPATCHED"].includes(currentStatus)) {
      return res.status(409).json({
        message: "Order must be CONFIRMED before dispatch",
        code: "INVALID_DISPATCH_SEQUENCE",
      });
    }

    // If already fully dispatched, return existing data
    if (order.shiprocketShipmentId && order.shiprocketAwb) {
      return res.json({
        alreadyDispatched: true,
        shipmentId: order.shiprocketShipmentId,
        awb: order.shiprocketAwb,
        courierName: order.shiprocketCourierName,
        exactRate: order.shiprocketChargeAmount || order.shiprocketCourierRate,
      });
    }

    // Step 1a: Create Shiprocket order (no AWB, no money deducted)
    const payload = mapOrderToShiprocketPayload(order);
    let createResponse;
    try {
      createResponse = await createShiprocketOrder(payload);
    } catch (err) {
      return res.status(400).json({ message: err.message || "Failed to create Shiprocket order" });
    }

    const shipmentId = extractShiprocketShipmentId(createResponse);
    if (!shipmentId) {
      return res.status(400).json({ message: "Shiprocket did not return shipment_id" });
    }

    // Step 1b: Fetch order details from Shiprocket to get exact assigned courier + rate
    let exactRate = null;
    let courierName = null;
    let courierId = null;
    let chargeableWeight = null;

    try {
      const token = await getShiprocketToken();
      const { default: axios } = await import("axios");
      const detailRes = await axios.get(
        `https://apiv2.shiprocket.in/v1/external/orders/show/${createResponse?.data?.order_id || createResponse?.order_id}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const orderData = detailRes?.data?.data || detailRes?.data || {};
      // IMPORTANT: Only use shipping_charges or freight_charge — NOT net_total (that is the order product value, not shipping cost)
      const shiprocketShippingRate = Number(orderData.shipping_charges || orderData.freight_charge || 0);
      if (shiprocketShippingRate > 0) {
        exactRate = shiprocketShippingRate;
      }
      courierName = orderData.courier_name || null;
      courierId = orderData.courier_id || null;
      chargeableWeight = orderData.chargeable_weight || null;
    } catch (detailErr) {
      // Silently fall through to serviceability estimate below
    }

    // Always try serviceability estimate as fallback (or primary if order details had no shipping rate)
    if (!exactRate) {
      try {
        const courierSelection = await getShiprocketCourierSelection(order);
        exactRate = courierSelection?.selectedCourier?.rate || null;
        if (!courierName) courierName = courierSelection?.selectedCourier?.courier_name || null;
        if (!courierId) courierId = courierSelection?.selectedCourier?.courier_id || null;
      } catch (_) {}
    }

    return res.json({
      success: true,
      shipmentId,
      exactRate,
      courierName,
      courierId,
      chargeableWeight,
      weight: payload.weight,
      dimensions: { length: payload.length, breadth: payload.breadth, height: payload.height },
      message: exactRate
        ? `Shiprocket will deduct approx ₹${exactRate} for this shipment`
        : "Rate could not be determined. Proceed with caution.",
    });
  } catch (err) {
    console.error("[PREPARE_DISPATCH_ERROR]", err);
    res.status(500).json({ message: "Server error during dispatch preparation" });
  }
};

export const dispatchOrder = async (req, res) => {
  try {
    const { orderId, force = false, confirmedShipmentId } = req.body || {};
    const targetOrderId = orderId || req.params.orderId;

    if (!targetOrderId) {
      return res.status(400).json({ message: "orderId is required" });
    }

    const order = await Order.findById(targetOrderId).populate("user", "name email phone");
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const currentStatus = normalizeOrderStatus(order.status);
    if (!["CONFIRMED", "DISPATCHED"].includes(currentStatus)) {
      return res.status(409).json({
        message: "Order must be confirmed before dispatch",
        code: "INVALID_DISPATCH_SEQUENCE",
      });
    }

    if (!force && order.shiprocketShipmentId && order.shiprocketAwb) {
      return res.json({
        message: "Order already dispatched",
        order,
        shiprocket: {
          shipmentId: order.shiprocketShipmentId,
          awb: order.shiprocketAwb,
          labelUrl: order.shiprocketLabelUrl,
          trackingUrl: order.trackingUrl,
          courierId: order.shiprocketCourierId || null,
          courierName: order.shiprocketCourierName || order.courierName || null,
          rate: order.shiprocketCourierRate ?? null,
          rating: order.shiprocketCourierRating ?? null,
          chargeableWeight: order.shiprocketChargeableWeight ?? null,
          estimatedDeliveryDays: order.shiprocketEstimatedDeliveryDays ?? null,
        },
      });
    }

    let courierSelection;
    // If admin already confirmed with a pre-created shipmentId (from prepareDispatch), skip re-creation
    if (confirmedShipmentId) {
      const shipmentId = confirmedShipmentId;
      syncShiprocketFields(order, { shipmentId, status: "DISPATCHED" });
      let awbResponse = null;
      let awbCode = null;
      const warnings = [];
      try {
        awbResponse = await generateAWB(shipmentId, order.shiprocketCourierId);
        awbCode = extractShiprocketAwbCode(awbResponse);
        if (awbCode) {
          syncShiprocketFields(order, {
            shipmentId, awbCode,
            trackingUrl: awbResponse?.tracking_url || awbResponse?.data?.tracking_url || null,
            status: "DISPATCHED",
          });
        } else {
          warnings.push({ stage: "awb", message: "Shiprocket did not return a valid AWB code" });
        }
      } catch (error) {
        warnings.push({ stage: "awb", message: error.message });
      }
      try { const lr = await generateLabel(shipmentId); if (lr?.label_url) order.shiprocketLabelUrl = lr.label_url; } catch (_) {}
      try { await generateManifest(shipmentId); } catch (_) {}
      try { await schedulePickup(shipmentId); } catch (_) {}
      await order.save();
      return res.json({
        success: true,
        message: awbCode ? "Order dispatched successfully" : "Order created but AWB pending",
        awb: awbCode,
        shipmentId,
        warnings,
        order,
      });
    }

    try {
      courierSelection = await getShiprocketCourierSelection(order);
    } catch (selectionError) {
      const payload = selectionError.shiprocket || { message: selectionError.message };
      return res.status(400).json({
        message: payload.message || "Failed to fetch Shiprocket courier serviceability",
        shiprocketError: payload,
      });
    }

    syncShiprocketCourierSelection(order, courierSelection.selectedCourier);

    const payload = mapOrderToShiprocketPayload(order);
    const createResponse = await createShiprocketOrder(payload);
    const shipmentId = extractShiprocketShipmentId(createResponse);

    if (!shipmentId) {
      return res.status(400).json({
        message: "Shiprocket did not return shipment_id",
        shiprocketError: createResponse,
      });
    }

    syncShiprocketFields(order, {
      shipmentId,
      status: "DISPATCHED",
    });

    let awbResponse = null;
    let awbCode = null;
    const warnings = [];

    try {
      awbResponse = await generateAWB(shipmentId, order.shiprocketCourierId);
      awbCode = extractShiprocketAwbCode(awbResponse);
      if (awbCode) {
        syncShiprocketFields(order, {
          shipmentId,
          awbCode,
          trackingUrl:
            awbResponse?.tracking_url ||
            awbResponse?.tracking ||
            awbResponse?.data?.tracking_url ||
            null,
          status: "DISPATCHED",
        });
      } else {
        warnings.push({ stage: "awb", message: "Shiprocket did not return a valid AWB code" });
      }
    } catch (error) {
      warnings.push({ stage: "awb", message: error.message });
    }

    try {
      const labelRes = await generateLabel(shipmentId);
      if (labelRes?.label_url) {
        order.shiprocketLabelUrl = labelRes.label_url;
      }
    } catch (error) {
      warnings.push({ stage: "label", message: error.message });
    }

    const extraWarnings = await getDispatchWarnings(shipmentId);
    warnings.push(...extraWarnings.filter((item) => item.message));

    await order.save();

    return res.json({
      message: "Order dispatched successfully",
      order,
      shiprocket: {
        shipmentId: order.shiprocketShipmentId,
        awb: order.shiprocketAwb,
        labelUrl: order.shiprocketLabelUrl,
        trackingUrl: order.trackingUrl,
        courierId: order.shiprocketCourierId || null,
        courierName: order.shiprocketCourierName || order.courierName || null,
        rate: order.shiprocketCourierRate ?? null,
        rating: order.shiprocketCourierRating ?? null,
        chargeableWeight: order.shiprocketChargeableWeight ?? null,
        estimatedDeliveryDays: order.shiprocketEstimatedDeliveryDays ?? null,
      },
      awbResponse,
      warnings,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Failed to dispatch order",
    });
  }
};

export const trackShipmentByAwb = async (req, res) => {
  try {
    const awb = String(req.params.awb || req.query.awb || "").trim();
    if (!awb) {
      return res.status(400).json({ message: "awb is required" });
    }

    const tracking = await trackShipment(awb);
    const trackingStatus = extractShiprocketTrackingStatus(tracking);
    const normalizedStatus = normalizeShiprocketStatus(trackingStatus);

    const order = await Order.findOne({
      $or: [{ shiprocketAwb: awb }, { awbCode: awb }],
    });

    if (order && normalizedStatus) {
      const transition = canTransitionOrderStatus(order.status || order.orderStatus, normalizedStatus);
      if (transition.ok) {
        order.status = normalizedStatus;
        order.orderStatus = normalizedStatus;
        await order.save();
      }
    }

    return res.json({
      message: "Shipment tracking fetched successfully",
      awb,
      order,
      tracking,
      trackingStatus: normalizedStatus || trackingStatus || null,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Failed to track shipment",
    });
  }
};

export const handleShiprocketWebhook = async (req, res) => {
  try {
    const event = parseShiprocketWebhookPayload(req.body);
    const query = { $or: [] };

    if (event.shipmentId) query.$or.push({ shiprocketShipmentId: event.shipmentId }, { shipmentId: event.shipmentId });
    if (event.awbCode) query.$or.push({ shiprocketAwb: event.awbCode }, { awbCode: event.awbCode });
    if (event.orderId) {
      query.$or.push({ orderId: event.orderId });
      if (/^[a-fA-F0-9]{24}$/.test(event.orderId)) {
        query.$or.push({ _id: event.orderId });
      }
    }

    if (query.$or.length === 0) {
      return res.status(400).json({ message: "Webhook payload did not include a shipment reference" });
    }

    const order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ message: "Order not found for Shiprocket webhook" });
    }

    const previousStatus = order.status || order.orderStatus;

    syncShiprocketFields(order, {
      shipmentId: event.shipmentId || order.shiprocketShipmentId,
      awbCode: event.awbCode || order.shiprocketAwb,
      courierName: event.courierName || order.courierName,
      trackingUrl: event.trackingUrl || order.trackingUrl,
      status: event.normalizedStatus || event.status || order.status,
    });

    const currentStatus = order.status || order.orderStatus;

    // Automation: Handle Stock Restoration and Auto-Refund for RTO/CANCELLED
    if (currentStatus !== previousStatus && ["CANCELLED", "RETURNED"].includes(currentStatus)) {
      // 1. Restore Stock
      if (!order.stockRestoredOnCancel) {
        for (const item of order.items || order.cartItems || []) {
          const productId = item.product?._id || item.product || item.productId?._id || item.productId;
          if (productId) {
            await Product.findByIdAndUpdate(productId, {
              $inc: { stockQuantity: Number(item.quantity || 1) },
            });
          }
        }
        order.stockRestoredOnCancel = true;
      }

      // 2. Auto-Initiate Refund if Prepaid (Deducting Shiprocket charges if incurred)
      const { processRefundInternal } = await import("./payment.controller.js");
      const paidAmount = Number(order.payableAmount || order.totalAmount || 0);
      const srCharge = Number(order.shiprocketChargeAmount || 0);
      const refundAmount = Math.max(0, paidAmount - srCharge);

      if (paidAmount > 0 && order.paymentStatus === "paid") {
        try {
          await processRefundInternal(
            order,
            order.user,
            null, // No adminId (system automated)
            req.headers,
            req.ip,
            previousStatus,
            refundAmount // Deduct shipping from refund
          );
          
          if (srCharge > 0) {
            order.refundMessage = `Refunded INR ${refundAmount.toFixed(2)} after deducting INR ${srCharge.toFixed(2)} Shiprocket charges.`;
          }
        } catch (refundErr) {
          console.error(`[Shiprocket Webhook] Auto-refund failed for order ${order._id}:`, refundErr);
          order.refundError = refundErr.message;
        }
      }
    }

    await order.save();


    return res.json({
      message: "Shiprocket webhook processed successfully",
      order,
    });
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Failed to process Shiprocket webhook",
    });
  }
};

export const handleShiprocketDeliveredWebhook = async (req, res) => {
  const eventLabel = "shiprocket.delivered";

  try {
    const event = parseShiprocketWebhookPayload(req.body);
    const eventStatus = normalizeShiprocketStatus(event.normalizedStatus || event.status);
    const eventName = String(req.body?.event || req.body?.status || req.body?.current_status || "").toLowerCase();

    if (eventStatus !== "DELIVERED" && !eventName.includes("deliver")) {
      console.warn(`[${eventLabel}] rejected non-delivered payload`, {
        event: eventName || null,
        orderId: event.orderId || null,
        shipmentId: event.shipmentId || null,
        awbCode: event.awbCode || null,
      });

      return res.status(400).json({
        message: "This endpoint only accepts delivered events",
        code: "INVALID_DELIVERED_EVENT",
      });
    }

    const query = { $or: [] };
    if (event.shipmentId) query.$or.push({ shiprocketShipmentId: event.shipmentId }, { shipmentId: event.shipmentId });
    if (event.awbCode) query.$or.push({ shiprocketAwb: event.awbCode }, { awbCode: event.awbCode });
    if (event.orderId) {
      query.$or.push({ orderId: event.orderId });
      if (/^[a-fA-F0-9]{24}$/.test(event.orderId)) {
        query.$or.push({ _id: event.orderId });
      }
    }

    if (query.$or.length === 0) {
      console.warn(`[${eventLabel}] payload validation failed - missing order reference`, {
        event: eventName || null,
        shipmentId: event.shipmentId || null,
        awbCode: event.awbCode || null,
        orderId: event.orderId || null,
      });

      return res.status(400).json({
        message: "Webhook payload did not include a shipment, AWB, or order reference",
        code: "INVALID_WEBHOOK_PAYLOAD",
      });
    }

    const order = await Order.findOne(query);
    if (!order) {
      console.warn(`[${eventLabel}] order not found`, {
        event: eventName || null,
        shipmentId: event.shipmentId || null,
        awbCode: event.awbCode || null,
        orderId: event.orderId || null,
      });

      return res.status(404).json({
        message: "Order not found for Shiprocket delivered event",
        code: "ORDER_NOT_FOUND",
      });
    }

    const transition = canTransitionOrderStatus(order.status || order.orderStatus, "DELIVERED");
    if (!transition.ok) {
      console.warn(`[${eventLabel}] invalid transition ignored`, {
        orderId: String(order._id),
        fromStatus: transition.from,
        requestedStatus: transition.to,
        allowedNextStatuses: transition.allowedNext,
        shipmentId: event.shipmentId || null,
        awbCode: event.awbCode || null,
      });

      return res.status(409).json({
        message: transition.message,
        code: transition.code,
        fromStatus: transition.from,
        requestedStatus: transition.to,
        allowedNextStatuses: transition.allowedNext,
      });
    }

    syncShiprocketFields(order, {
      shipmentId: event.shipmentId || order.shiprocketShipmentId,
      awbCode: event.awbCode || order.shiprocketAwb,
      courierName: event.courierName || order.courierName,
      trackingUrl: event.trackingUrl || order.trackingUrl,
      status: "DELIVERED",
    });

    order.status = "DELIVERED";
    order.orderStatus = "DELIVERED";
    await order.save();

    console.info(`[${eventLabel}] order marked delivered`, {
      orderId: String(order._id),
      shipmentId: order.shiprocketShipmentId || event.shipmentId || null,
      awbCode: order.shiprocketAwb || event.awbCode || null,
      previousStatus: transition.from,
      newStatus: "DELIVERED",
    });

    return res.json({
      message: "Shiprocket delivered event processed successfully",
      processed: true,
      orderId: order._id,
      status: order.status,
    });
  } catch (error) {
    console.error(`[${eventLabel}] processing error`, error);
    return res.status(500).json({
      message: error.message || "Failed to process Shiprocket delivered webhook",
      code: "SHIPROCKET_DELIVERED_WEBHOOK_FAILED",
    });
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
        const order = await Order.findById(orderId).populate("user");
        if (!order) {
          results.failed.push({ orderId, reason: "Order not found" });
          continue;
        }

        const normalizedTarget = normalizeOrderStatus(status);
        const previousStatus = normalizeOrderStatus(order.status || order.orderStatus);
        const transition = canTransitionOrderStatus(previousStatus, normalizedTarget);
        
        if (!transition.ok) {
          results.failed.push({ orderId, reason: transition.message });
          continue;
        }

        order.status = normalizedTarget;
        order.orderStatus = normalizedTarget;

        // SIDE EFFECTS: If moving to CANCELLED
        if (normalizedTarget === "CANCELLED") {
          // 1. Restore Stock
          if (!order.stockRestoredOnCancel) {
            for (const item of order.items || []) {
              const pId = item.product?._id || item.product;
              if (pId) {
                await Product.findByIdAndUpdate(pId, {
                  $inc: { stockQuantity: Number(item.quantity || 0) },
                });
              }
            }
            order.stockRestoredOnCancel = true;
          }

          // 2. Notify Shiprocket if Dispatched
          if (previousStatus === "DISPATCHED" && order.shiprocketOrderId) {
            try {
              const cancelRes = await cancelShiprocketOrders([order.shiprocketOrderId]);
              if (cancelRes?.status === 200 || cancelRes?.status_code === 200 || cancelRes?.success) {
                order.shiprocketCancelStatus = "success";
              } else {
                order.shiprocketCancelStatus = "failed";
              }
            } catch (err) {
              console.error(`[BULK_CANCEL_SR_ERR] Order ${orderId}:`, err.message);
              order.shiprocketCancelStatus = "failed";
            }
          }

          // 3. Initiate Refund
          const { processRefundInternal } = await import("./payment.controller.js");
          const paidAmount = Number(order.payableAmount || order.totalAmount || 0);
          if (paidAmount > 0 && String(order.paymentStatus).toLowerCase() === "paid") {
            try {
              await order.save(); // Save state before refund
              await processRefundInternal(order, order.user?._id || order.user, req.user?._id, req.headers, req.ip, previousStatus);
            } catch (refErr) {
              console.error(`[BULK_CANCEL_REFUND_ERR] Order ${orderId}:`, refErr.message);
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
