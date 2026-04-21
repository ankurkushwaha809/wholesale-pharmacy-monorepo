import { getValidatedRazorpayConfig } from "./razorpayConfig.js";

const roundCurrency = (value) => Math.round(Number(value || 0) * 100) / 100;

export const calculateEstimatedRefundCompletionDate = (fromDate = null) => {
  const startDate = fromDate ? new Date(fromDate) : new Date();
  const targetDate = new Date(startDate);
  let workingDaysAdded = 0;
  const targetWorkingDays = 5;

  targetDate.setDate(targetDate.getDate() + 1);

  while (workingDaysAdded < targetWorkingDays) {
    const dayOfWeek = targetDate.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      workingDaysAdded++;
    }
    if (workingDaysAdded < targetWorkingDays) {
      targetDate.setDate(targetDate.getDate() + 1);
    }
  }

  return targetDate;
};

export const calculateExpectedRefundCreditWindow = (fromDate = null) => {
  const startSource = fromDate ? new Date(fromDate) : new Date();
  const startDate = new Date(startSource);
  const endDate = new Date(startSource);

  startDate.setDate(startDate.getDate() + 5);
  endDate.setDate(endDate.getDate() + 7);

  return {
    startDate,
    endDate,
  };
};

const fetchRazorpayRefund = async ({ refundId }) => {
  const razorpay = getValidatedRazorpayConfig();
  const response = await fetch(`https://api.razorpay.com/v1/refunds/${encodeURIComponent(String(refundId || "").trim())}`, {
    method: "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`${razorpay.keyId}:${razorpay.keySecret}`).toString("base64")}`,
    },
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  return { ok: response.ok, status: response.status, data };
};

export const syncRazorpayRefundTracking = async (order, { force = false } = {}) => {
  if (!order) {
    return { order: null, updated: false, gatewayRefund: null };
  }

  const refundId = String(order.razorpayRefundId || order.refundId || "").trim();
  if (!refundId) {
    return { order, updated: false, gatewayRefund: null };
  }

  const currentRefundStatus = String(order.refundStatus || "none").toLowerCase();
  if (!force && currentRefundStatus === "failed" && order.refundFailureReason) {
    return { order, updated: false, gatewayRefund: null };
  }

  if (!force && currentRefundStatus === "completed" && order.refundProcessed) {
    return { order, updated: false, gatewayRefund: null };
  }

  let gateway = null;
  try {
    gateway = await fetchRazorpayRefund({ refundId });
  } catch {
    return { order, updated: false, gatewayRefund: null };
  }

  if (!gateway?.ok || !gateway?.data) {
    return { order, updated: false, gatewayRefund: null };
  }

  const refundEntity = gateway.data;
  const gatewayStatus = String(refundEntity.status || "").toLowerCase();
  const gatewayAmount = roundCurrency(Number(refundEntity.amount || 0) / 100);
  const gatewayUpdatedAt = refundEntity.created_at ? new Date(Number(refundEntity.created_at) * 1000) : new Date();
  const isProcessed = gatewayStatus === "processed";
  const isFailed = gatewayStatus === "failed";
  const isPending = !isProcessed && !isFailed;
  const expectedCreditWindow = calculateExpectedRefundCreditWindow(order.refundRequestedAt || gatewayUpdatedAt);

  order.refundId = refundId;
  order.razorpayRefundId = refundId;
  order.refundGatewayStatus = gatewayStatus || order.refundGatewayStatus || null;
  order.refundGatewayAmount = gatewayAmount || order.refundGatewayAmount || 0;
  order.refundGatewayUpdatedAt = gatewayUpdatedAt;
  order.refundExpectedCreditStartDate = expectedCreditWindow.startDate;
  order.refundExpectedCreditEndDate = expectedCreditWindow.endDate;

  if (isProcessed) {
    order.refundStatus = "completed";
    order.refundProcessed = true;
    order.refundInProgress = false;
    order.paymentStatus = "refunded";
    order.refundAt = order.refundAt || gatewayUpdatedAt;
    order.refundError = null;
    order.refundFailureReason = null;
  } else if (isFailed) {
    order.refundStatus = "failed";
    order.refundProcessed = false;
    order.refundInProgress = false;
    order.paymentStatus = "refund_pending";
    order.refundError = refundEntity.error_description || refundEntity.error_reason || refundEntity.error || "Refund failed on Razorpay";
    order.refundFailureReason = order.refundError;
  } else if (isPending) {
    order.refundStatus = currentRefundStatus === "pending" ? "pending" : "processing";
    order.refundProcessed = false;
    order.refundInProgress = false;
    order.paymentStatus = "refund_pending";
    order.refundError = null;
    order.refundFailureReason = null;
    if (!order.refundRequestedAt) {
      order.refundRequestedAt = gatewayUpdatedAt;
    }
    if (!order.refundEstimatedCompletionDate) {
      order.refundEstimatedCompletionDate = calculateEstimatedRefundCompletionDate(order.refundRequestedAt || gatewayUpdatedAt);
    }
  }

  await order.save();
  return {
    order,
    updated: true,
    gatewayRefund: {
      id: refundId,
      status: gatewayStatus,
      amount: gatewayAmount,
      raw: refundEntity,
    },
  };
};
