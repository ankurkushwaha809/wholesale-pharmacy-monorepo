import { getValidatedRazorpayConfig } from "./razorpayConfig.js";

const roundCurrency = (value) => Math.round(Number(value || 0) * 100) / 100;

const addWorkingDays = (fromDate, days) => {
  const baseDate = fromDate ? new Date(fromDate) : new Date();
  const result = new Date(baseDate);
  let added = 0;

  while (added < days) {
    result.setDate(result.getDate() + 1);
    const dayOfWeek = result.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      added++;
    }
  }

  return result;
};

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
  const startDate = addWorkingDays(fromDate, 5);
  const endDate = addWorkingDays(fromDate, 7);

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

const fetchRazorpayPayment = async ({ paymentId }) => {
  const razorpay = getValidatedRazorpayConfig();
  const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(String(paymentId || "").trim())}`, {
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

export const syncRazorpayPaymentDetails = async (order) => {
  if (!order || !order.razorpayPaymentId) return order;
  
  // If already have both, no need to sync
  if (order.razorpayBank && order.razorpayVpa) return order;

  try {
    const gateway = await fetchRazorpayPayment({ paymentId: order.razorpayPaymentId });
    if (gateway.ok && gateway.data) {
      const paymentData = gateway.data;
      let modified = false;
      
      if (paymentData.bank && order.razorpayBank !== paymentData.bank) {
        order.razorpayBank = paymentData.bank;
        modified = true;
      }
      
      if (paymentData.vpa && order.razorpayVpa !== paymentData.vpa) {
        order.razorpayVpa = paymentData.vpa;
        modified = true;
      }
      
      if (modified) {
        await order.save();
      }
    }
  } catch (err) {
    console.error("Failed to sync razorpay payment details:", err);
  }
  
  return order;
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

  const hasExpectedCreditRange = Boolean(order.refundExpectedCreditStartDate && order.refundExpectedCreditEndDate);
  if (!force && currentRefundStatus === "completed" && order.refundProcessed && hasExpectedCreditRange) {
    return { order, updated: false, gatewayRefund: null };
  }

  let gateway = null;
  try {
    gateway = await fetchRazorpayRefund({ refundId });
  } catch {
    return { order: null, updated: false, gatewayRefund: null };
  }

  if (!gateway?.ok || !gateway?.data) {
    return { order: null, updated: false, gatewayRefund: null };
  }

  const refundEntity = gateway.data;
  const paymentGateway = await fetchRazorpayPayment({ paymentId: refundEntity.payment_id });
  const paymentRRN = paymentGateway?.data?.acquirer_data?.rrn || null;

  const gatewayStatus = String(refundEntity.status || "").toLowerCase();
  const gatewayAmount = roundCurrency(Number(refundEntity.amount || 0) / 100);
  const gatewayCreatedAt = refundEntity.created_at ? new Date(Number(refundEntity.created_at) * 1000) : null;
  const gatewayProcessedAt = refundEntity.processed_at ? new Date(Number(refundEntity.processed_at) * 1000) : null;
  const gatewayUpdatedAt = gatewayProcessedAt || gatewayCreatedAt || new Date();
  const isProcessed = gatewayStatus === "processed";
  const isFailed = gatewayStatus === "failed";
  const isPending = !isProcessed && !isFailed;
  const expectedCreditEndDate = order.refundExpectedCreditEndDate ? new Date(order.refundExpectedCreditEndDate) : null;
  const expectedCreditWindowExpired = Boolean(expectedCreditEndDate && !Number.isNaN(expectedCreditEndDate.getTime()) && expectedCreditEndDate.getTime() <= Date.now());

  order.refundId = refundId;
  order.razorpayRefundId = refundId;
  order.refundGatewayStatus = gatewayStatus || order.refundGatewayStatus || null;
  order.refundGatewayAmount = gatewayAmount || order.refundGatewayAmount || 0;
  order.refundGatewayUpdatedAt = gatewayUpdatedAt;

  // Sync Bank RRN / ARN if available in acquirer_data
  const rrn = refundEntity.acquirer_data?.rrn || null;
  const arn = refundEntity.acquirer_data?.arn || null;
  
  let updated = false;

  if (rrn && (!order.bankRRN || force)) {
      order.bankRRN = rrn;
      updated = true;
  }
  if (arn && (!order.bankARN || force)) {
      order.bankARN = arn;
      updated = true;
  }

  if (paymentRRN && (!order.paymentRRN || force)) {
      order.paymentRRN = paymentRRN;
      updated = true;
  }

  // Update individual items
  if (order.items && order.items.length > 0) {
      order.items.forEach(item => {
          if (item.razorpayRefundId === refundEntity.id) {
              if (rrn) item.bankRRN = rrn;
              if (arn) item.bankARN = arn;
              if (paymentRRN) item.paymentRRN = paymentRRN;
          }
      });
  }

  if (isProcessed) {
    const refundProcessedAt = gatewayProcessedAt || gatewayUpdatedAt;
    const creditWindow = calculateExpectedRefundCreditWindow(refundProcessedAt);
    
    // Automation: If gateway says processed, we mark as pending_credit until bank settlement
    order.refundStatus = "completed";
    order.refundProcessed = true;
    order.refundCreditStatus = "pending_credit";
    order.refundInProgress = false;
    order.paymentStatus = "refunded";
    order.refundAt = order.refundAt || refundProcessedAt || new Date();
    order.refundExpectedCreditStartDate = creditWindow.startDate;
    order.refundExpectedCreditEndDate = creditWindow.endDate;
    order.refundError = null;
    order.refundFailureReason = null;
  } else if (isFailed) {
    order.refundStatus = "failed";
    order.refundProcessed = false;
    order.refundCreditStatus = "none";
    order.refundInProgress = false;
    order.paymentStatus = "refund_pending";
    order.refundError = refundEntity.error_description || refundEntity.error_reason || refundEntity.error || "Refund failed on Razorpay";
    order.refundFailureReason = order.refundError;
  } else if (isPending) {
    order.refundStatus = currentRefundStatus === "pending" ? "pending" : "processing";
    order.refundProcessed = false;
    order.refundCreditStatus = "none";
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

  if (!isFailed && expectedCreditWindowExpired && String(order.refundGatewayStatus || "").toLowerCase() === "processed") {
    // Keep as pending_credit even if window expired, until real confirmation
    order.refundStatus = "completed";
    order.refundProcessed = true;
    order.refundCreditStatus = "pending_credit";
    order.paymentStatus = "refunded";
    order.refundAt = order.refundAt || new Date();
    order.refundError = null;
    order.refundFailureReason = null;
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
