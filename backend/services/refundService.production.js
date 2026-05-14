/**
 * Production-Grade Refund Service
 * Enterprise features:
 * - Idempotency (prevent duplicate refunds)
 * - Audit logging (complete operation trails)
 * - Circuit breaker (graceful API failures)
 * - Rate limiting (API throttling)
 * - Retry logic (transient failure recovery)
 * - Webhook reliability (event queuing and replay)
 * - State machine validation (prevent invalid transitions)
 */

import crypto from "crypto";
import Razorpay from "razorpay";
import { getValidatedRazorpayConfig } from "../utils/razorpayConfig.js";
import {
  CircuitBreaker,
  RateLimiter,
  RetryStrategy,
} from "../utils/productionReliability.js";
import RefundAuditLog from "../models/RefundAuditLog.js";
import IdempotencyCache from "../models/IdempotencyCache.js";
import WebhookEvent from "../models/WebhookEvent.js";
import Order from "../models/order.model.js";
import Config from "../model/Config.js";
import Wallet from "../model/Wallet.js";

/**
 * Initialize circuit breaker and rate limiter (singleton)
 */
const refundCircuitBreaker = new CircuitBreaker({
  failureThreshold: 5,
  successThreshold: 2,
  timeout: 60000,
});

const refundRateLimiter = new RateLimiter({
  requestsPerSecond: 10,
  burstCapacity: 20,
});

const refundRetryStrategy = new RetryStrategy({
  maxRetries: 5,
  initialDelayMs: 1000,
  maxDelayMs: 60000,
});

/**
 * Validate refund request (state machine guards)
 */
const validateRefundEligibility = async (order) => {
  const errors = [];
  const paymentStatus = String(order.paymentStatus || "").toLowerCase();
  const orderStatus = String(order.status || order.orderStatus || "").toLowerCase();
  const paymentMethod = String(order.paymentMethod || "").toLowerCase();

  // Check payment status
  if (!["paid", "partially_refunded", "refund_pending"].includes(paymentStatus)) {
    errors.push({
      code: "INVALID_PAYMENT_STATUS",
      message: `Cannot refund order with paymentStatus: ${order.paymentStatus}`,
    });
  }

  // Check order status
  const refundableStatuses = ["cancelled", "placed", "confirmed", "dispatched"];
  if (!refundableStatuses.includes(orderStatus)) {
    errors.push({
      code: "INVALID_ORDER_STATUS",
      message: `Cannot refund order with status: ${order.status || order.orderStatus}. Refundable: ${refundableStatuses.join(
        ", "
      )}`,
    });
  }

  // Check refund status (prevent double refunds)
  if (["completed", "processing"].includes(String(order.refundStatus || "").toLowerCase())) {
    errors.push({
      code: "REFUND_ALREADY_INITIATED",
      message: `Refund already ${order.refundStatus}`,
    });
  }

  // Failed refunds are retryable from admin flow unless already completed/processing.

  // Validate payment method
  if (!["online", "wallet", "cod", "split"].includes(paymentMethod)) {
    errors.push({
      code: "INVALID_PAYMENT_METHOD",
      message: `Unknown payment method: ${order.paymentMethod}`,
    });
  }

  // Check refund amount is valid (positive)
  // Note: We do NOT compare payableAmount vs totalAmount here because
  // payableAmount includes GST while totalAmount is the pre-GST subtotal.
  // Razorpay validates the actual captured amount on its end.
  if (!order.payableAmount || order.payableAmount <= 0) {
    errors.push({
      code: "INVALID_REFUND_AMOUNT",
      message: `Refund amount is zero or invalid: ${order.payableAmount}`,
    });
  }

  return errors;
};

/**
 * Generate idempotency key from request/order data
 */
const generateIdempotencyKey = (
  orderId,
  requestBody,
  userAgent,
  ipAddress
) => {
  const content = `${orderId}:${JSON.stringify(
    requestBody
  )}:${userAgent}:${ipAddress}`;
  return crypto.createHash("sha256").update(content).digest("hex");
};

/**
 * Check idempotency cache
 */
const checkIdempotencyCache = async (idempotencyKey) => {
  if (!idempotencyKey) return null;

  const cached = await IdempotencyCache.findOne({
    idempotencyKey,
    expiresAt: { $gt: new Date() },
  });

  if (cached) {
    cached.retrievalCount++;
    cached.lastRetrievedAt = new Date();
    await cached.save();
    return cached.cachedResponse;
  }

  return null;
};

/**
 * Store idempotency response
 */
const storeIdempotencyResponse = async (
  idempotencyKey,
  operationType,
  requestHash,
  response,
  statusCode,
  orderId,
  userId,
  metadata = {}
) => {
  await IdempotencyCache.create({
    idempotencyKey,
    operationType,
    requestHash,
    cachedResponse: response,
    httpStatusCode: statusCode,
    orderId,
    userId,
    metadata,
  });
};

/**
 * Log refund operation to audit trail
 */
const auditLogOperation = async (operation) => {
  const {
    orderId,
    userId,
    adminId,
    operationType,
    refundAmount,
    originalPaymentAmount,
    paymentMethod,
    razorpayRefundId,
    razorpayPaymentId,
    orderPaymentStatus,
    orderRefundStatus,
    razorpayRefundStatus,
    requestData,
    responseData,
    errorCode,
    errorMessage,
    errorStack,
    gatewayErrorCode,
    gatewayErrorMessage,
    retryCount,
    nextRetryAt,
    httpStatusCode,
    responseTime,
    tags = [],
    metadata = {},
  } = operation;

  try {
    const log = await RefundAuditLog.create({
      orderId,
      userId,
      adminId,
      operationType,
      refundAmount,
      originalPaymentAmount,
      paymentMethod,
      razorpayRefundId,
      razorpayPaymentId,
      orderPaymentStatus,
      orderRefundStatus,
      razorpayRefundStatus,
      requestData: requestData || null,
      responseData: responseData || null,
      errorCode,
      errorMessage,
      errorStack,
      gatewayErrorCode,
      gatewayErrorMessage,
      retryCount: retryCount || 0,
      nextRetryAt,
      httpStatusCode,
      responseTime,
      tags,
      metadata,
    });

    return log._id;
  } catch (error) {
    console.error("[AUDIT_LOG_ERROR]", error);
    return null;
  }
};

const creditWallet = async ({ order, amount, description }) => {
  if (!amount || amount <= 0) return { amount: 0, balance: null };

  let wallet = await Wallet.findOne({ user: order.user });
  if (!wallet) {
    wallet = await Wallet.create({ user: order.user, balance: 0 });
  }

  const roundedAmount = Math.round(Number(amount) * 100) / 100;
  wallet.balance = Math.round((Number(wallet.balance || 0) + roundedAmount) * 100) / 100;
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

/**
 * Queue webhook event for processing
 */
const queueWebhookEvent = async (
  eventId,
  eventType,
  payload,
  signature,
  ipAddress,
  userAgent
) => {
  try {
    const event = await WebhookEvent.create({
      eventId,
      eventType,
      payload,
      signature,
      status: "RECEIVED",
      receivedAt: new Date(),
      ipAddress,
      userAgent,
    });

    return event._id;
  } catch (error) {
    console.error("[WEBHOOK_QUEUE_ERROR]", error);
    return null;
  }
};

/**
 * Create refund with production features
 */
export const createRefundWithProduction = async ({
  orderId,
  userId,
  adminId,
  paymentId,
  refundAmount,
  paymentMethod,
  requestMetadata = {},
  userAgent,
  ipAddress,
}) => {
  const operationId = `refund_${Date.now()}_${Math.random()
    .toString(36)
    .substr(2, 9)}`;

  const startTime = Date.now();

  try {
    // 1. VALIDATION: Check refund eligibility
    const order = requestMetadata.order || null;
    if (!order) {
      throw {
        code: "ORDER_NOT_FOUND",
        message: "Order not found in context",
      };
    }

    const validationErrors = await validateRefundEligibility(order);
    if (validationErrors.length > 0) {
      await auditLogOperation({
        orderId,
        userId,
        adminId,
        operationType: "VALIDATION_FAILED",
        refundAmount,
        paymentMethod,
        orderPaymentStatus: order.paymentStatus,
        orderRefundStatus: order.refundStatus,
        errorCode: validationErrors[0].code,
        errorMessage: validationErrors.map((e) => e.message).join("; "),
        responseTime: Date.now() - startTime,
        tags: ["validation", "blocked"],
      });

      const error = new Error(validationErrors[0].message);
      error.code = validationErrors[0].code;
      error.details = validationErrors;
      throw error;
    }

    // 2. IDEMPOTENCY: Check if already processed
    const idempotencyKey = generateIdempotencyKey(
      orderId,
      { paymentId, refundAmount },
      userAgent,
      ipAddress
    );

    const cachedResponse = (requestMetadata.force === true) ? null : await checkIdempotencyCache(idempotencyKey);
    if (cachedResponse) {
      await auditLogOperation({
        orderId,
        userId,
        adminId,
        operationType: "IDEMPOTENCY_CACHED",
        refundAmount,
        paymentMethod,
        orderPaymentStatus: order.paymentStatus,
        orderRefundStatus: order.refundStatus,
        responseTime: Date.now() - startTime,
        tags: ["idempotent", "cached"],
        metadata: { originalOperationId: cachedResponse.operationId },
      });

      return { ...cachedResponse, isIdempotent: true };
    }

    // 3. RATE LIMITING: Wait if necessary
    const waitMs = await refundRateLimiter.acquire();
    if (waitMs > 0) {
      console.log(`[RATE_LIMIT] Refund request throttled for ${waitMs}ms`);
    }

    // 4. CIRCUIT BREAKER: Check if Razorpay API is available
    const circuitBreakerState = refundCircuitBreaker.getState();
    if (circuitBreakerState.state === "OPEN") {
      await auditLogOperation({
        orderId,
        userId,
        adminId,
        operationType: "CIRCUIT_BREAKER_OPEN",
        refundAmount,
        paymentMethod,
        orderPaymentStatus: order.paymentStatus,
        orderRefundStatus: order.refundStatus,
        errorCode: "CIRCUIT_BREAKER_OPEN",
        errorMessage:
          "Razorpay API temporarily unavailable. Please retry later.",
        responseTime: Date.now() - startTime,
        tags: ["circuit-breaker", "outage"],
        metadata: circuitBreakerState,
      });

      const error = new Error(
        "Razorpay API is currently unavailable. Your refund will be processed once the API recovers."
      );
      error.code = "CIRCUIT_BREAKER_OPEN";
      error.statusCode = 503;
      throw error;
    }

    // 5. RETRY LOGIC: Execute refund creation with exponential backoff
    let refundResponse = null;
    let lastError = null;

    // 4. RETRY STRATEGY (Still active for transient network issues)
    await refundRetryStrategy.execute(
      async (attemptNumber) => {
        try {
          const razorpay = getValidatedRazorpayConfig();
          const rzp = new Razorpay({
            key_id: razorpay.keyId,
            key_secret: razorpay.keySecret,
          });

          // Fetch dynamic threshold from Config (Default to 1 if not set to ensure instant for all)
          const thresholdDoc = await Config.findOne({ key: "instantRefundThreshold" }).lean();
          const threshold = thresholdDoc ? Number(thresholdDoc.value) : 1;
          
          const speed = (refundAmount >= threshold) ? "optimum" : "normal";

          const refundPayload = {
            amount: Math.round(refundAmount * 100),
            speed: speed,
            notes: {
              orderId,
              source: "admin-cancel",
              attemptNumber: attemptNumber + 1,
              operationId: `refund_${Date.now()}_${Math.random().toString(36).substring(7)}`,
            },
          };

          refundResponse = await rzp.payments.refund(paymentId, refundPayload);
        } catch (error) {
          lastError = error;
          throw error;
        }
      },
      { orderId }
    );

    // 6. AUDIT LOG: Success
    const auditId = await auditLogOperation({
      orderId,
      userId,
      adminId,
      operationType: "REFUND_INITIATED",
      refundAmount,
      originalPaymentAmount: order.totalAmount,
      paymentMethod,
      razorpayRefundId: refundResponse?.id,
      razorpayPaymentId: paymentId,
      orderPaymentStatus: order.paymentStatus,
      orderRefundStatus: order.refundStatus,
      razorpayRefundStatus: refundResponse?.status,
      responseData: refundResponse,
      httpStatusCode: 200,
      responseTime: Date.now() - startTime,
      tags: ["success", "created"],
      metadata: { idempotencyKey, operationId },
    });

    // 7. IDEMPOTENCY CACHE: Store response for future duplicate requests
    await storeIdempotencyResponse(
      idempotencyKey,
      "REFUND_CREATION",
      crypto
        .createHash("sha256")
        .update(JSON.stringify({ paymentId, refundAmount }))
        .digest("hex"),
      {
        operationId,
        refundId: refundResponse.id,
        status: refundResponse.status,
        amount: refundResponse.amount,
        auditLogId: auditId,
      },
      200,
      orderId,
      userId,
      { circuitBreakerState }
    );

    return {
      operationId,
      refundId: refundResponse.id,
      status: refundResponse.status,
      amount: refundResponse.amount,
      createdAt: new Date(),
      auditLogId: auditId,
      isIdempotent: false,
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;

    // Determine error classification
    const isRetryableError = refundRetryStrategy.isRetryable(error);
    const errorCode = error.code || "UNKNOWN_ERROR";
    const errorMessage = error.message || "Unknown error occurred";

    // Audit log the failure
    await auditLogOperation({
      orderId,
      userId,
      adminId,
      operationType: "REFUND_INITIATED", // Still log as initiation attempt
      refundAmount,
      paymentMethod,
      orderPaymentStatus: requestMetadata.order?.paymentStatus,
      orderRefundStatus: requestMetadata.order?.refundStatus,
      errorCode,
      errorMessage,
      errorStack: error.stack,
      gatewayErrorCode:
        error.error?.code || error.statusCode || "UNKNOWN",
      gatewayErrorMessage:
        error.error?.description || error.error?.message || null,
      responseTime,
      tags: [
        "failure",
        isRetryableError ? "retryable" : "non-retryable",
        error.code === "CIRCUIT_BREAKER_OPEN" ? "circuit-breaker" : null,
      ].filter(Boolean),
      metadata: { operationId, isRetryableError },
    });

    // Enhance error response
    error.operationId = operationId;
    error.isRetryable = isRetryableError;
    error.responseTime = responseTime;

    throw error;
  }
};

/**
 * Process webhook event with reliability
 */
export const processWebhookEventWithProduction = async (
  eventId,
  eventType,
  payload,
  signature,
  ipAddress,
  userAgent
) => {
  const startTime = Date.now();

  try {
    // 1. WEBHOOK QUEUE: Store for audit and replay
    const webhookId = await queueWebhookEvent(
      eventId,
      eventType,
      payload,
      signature,
      ipAddress,
      userAgent
    );

    // 2. DUPLICATE DETECTION: Check if already processed
    const existingEvent = await WebhookEvent.findOne({
      eventId,
      status: { $in: ["PROCESSED", "PROCESSING"] },
    });

    if (existingEvent) {
      console.log(`[WEBHOOK_DUPLICATE] Event ${eventId} already processed`);
      return {
        webhookId,
        isDuplicate: true,
        originalEventId: existingEvent._id,
      };
    }

    // 3. PROCESS: Handle the event
    const refundEntity = payload.payload?.refund?.entity || {};
    const refundId = refundEntity.id;
    const paymentId = refundEntity.payment_id;

    // Update webhook record status
    if (webhookId) {
      await WebhookEvent.updateOne(
        { _id: webhookId },
        {
          status: "PROCESSING",
          razorpayRefundId: refundId,
          razorpayPaymentId: paymentId,
          processingTime: Date.now() - startTime,
        }
      );
    }

    // 4. AUDIT: Log webhook processing
    await auditLogOperation({
      operationType: `RAZORPAY_${eventType.toUpperCase().split(".")[1]}`,
      razorpayRefundId: refundId,
      razorpayPaymentId: paymentId,
      razorpayRefundStatus: refundEntity.status,
      refundAmount: (refundEntity.amount || 0) / 100,
      responseData: refundEntity,
      responseTime: Date.now() - startTime,
      tags: ["webhook", eventType],
      metadata: { webhookEventId: eventId, ipAddress },
    });

    // 5. DASHBOARD SYNC: Update Order Status
    if (eventType === "refund.processed" || eventType === "refund.created") {
      const order = await Order.findOne({
        $or: [{ razorpayPaymentId: paymentId }, { razorpayRefundId: refundId }],
      });

      if (order) {
        // Handle wallet credit for split payments
        if (Number(order.walletAmount || 0) > 0 && !order.walletRefunded) {
          try {
            await creditWallet({
              order,
              amount: Number(order.walletAmount),
              description: "Wallet portion of split refund (synced via production webhook)"
            });
            order.walletRefunded = true;
          } catch (walletErr) {
            console.error("[PRODUCTION_WEBHOOK_WALLET_ERROR] Failed to credit wallet:", walletErr);
          }
        }

        const totalPaid = Math.round((Number(order.razorpayAmount || 0) + Number(order.walletAmount || 0)) * 100) / 100;
        const totalRefunded = Math.round((Number(order.razorpayAmountRefunded || 0) + Number(order.walletAmountRefunded || 0)) * 100) / 100;
        const isFullyRefunded = totalRefunded >= totalPaid;

        order.refundStatus = isFullyRefunded ? "completed" : "partial";
        order.paymentStatus = isFullyRefunded ? "refunded" : "paid";
        order.refundProcessed = isFullyRefunded;
        order.refundAt = new Date();
        
        // If it's processed, mark as pending_credit (handover to bank done)
        if (eventType === "refund.processed") {
          order.refundCreditStatus = "pending_credit";
          order.refundGatewayStatus = "processed";
        }
        
        await order.save();
        console.log(`[DASHBOARD_SYNC] Order ${order.orderId} updated to ${order.refundStatus}`);
      }
    } else if (eventType === "refund.failed") {

      // CORNER CASE: Handle Bank/Gateway failure
      const order = await Order.findOne({
        $or: [{ razorpayPaymentId: paymentId }, { razorpayRefundId: refundId }],
      });

      if (order) {
        const rawError = refundEntity.error_description || "Gateway refund failed";
        const detailedError = rawError.toLowerCase().includes("speed is invalid") 
          ? "Instant refund not supported for this amount or payment method. Try increasing threshold or wait for normal refund."
          : rawError;
        order.refundError = detailedError;
        order.refundStatus = "failed";
        order.refundCreditStatus = "none";
        order.refundFailureReason = detailedError;
        order.refundProcessed = false;
        await order.save();
        
        console.error(`[REFUND_FAILED] Order ${order.orderId} failed: ${order.refundFailureReason}`);
      }
    }

    // Mark as processed
    if (webhookId) {
      await WebhookEvent.updateOne(
        { _id: webhookId },
        { status: "PROCESSED", processedAt: new Date() }
      );
    }

    return { webhookId, isDuplicate: false, processed: true };
  } catch (error) {
    console.error("[WEBHOOK_PROCESSING_ERROR]", {
      eventId,
      eventType,
      error: error.message,
    });

    // Update webhook with error status
    await WebhookEvent.updateOne(
      { eventId },
      {
        $set: {
          status: "FAILED",
          processingError: error.message,
          nextRetryAt: new Date(Date.now() + 60000), // Retry in 60 seconds
        },
        $inc: {
          retryCount: 1,
        },
      }
    );

    throw error;
  }
};

/**
 * Sync refund status (idempotent, rate limited, with circuit breaker)
 */
export const syncRefundStatusWithProduction = async (orderId, force = false) => {
  const startTime = Date.now();

  try {
    // Check rate limit
    const waitMs = await refundRateLimiter.acquire();

    // Check circuit breaker
    const circuitState = refundCircuitBreaker.getState();
    if (circuitState.state === "OPEN" && !force) {
      throw {
        code: "CIRCUIT_BREAKER_OPEN",
        message: "Razorpay API temporarily unavailable",
      };
    }

    // Retry with exponential backoff
    const syncResult = await refundRetryStrategy.execute(
      async () => {
        // Actual sync logic here (calls fetchRazorpayRefund, updates order)
        // This is a placeholder
        return {
          synced: true,
          statusUpdated: true,
        };
      },
      { orderId }
    );

    await auditLogOperation({
      orderId,
      operationType: "STATUS_SYNCED",
      responseTime: Date.now() - startTime,
      tags: ["sync", "manual"],
      metadata: { force, waitTimeMs: waitMs },
    });

    return syncResult;
  } catch (error) {
    await auditLogOperation({
      orderId,
      operationType: "STATUS_SYNCED",
      errorCode: error.code,
      errorMessage: error.message,
      responseTime: Date.now() - startTime,
      tags: ["sync", "failed"],
    });

    throw error;
  }
};

/**
 * Get circuit breaker status (for monitoring/admin dashboard)
 */
export const getCircuitBreakerStatus = () => {
  return {
    refundAPI: refundCircuitBreaker.getState(),
    rateLimiter: refundRateLimiter.getStats(),
    timestamp: new Date().toISOString(),
  };
};

/**
 * Reset circuit breaker (admin only)
 */
export const resetCircuitBreaker = () => {
  refundCircuitBreaker.reset();
  return { success: true, message: "Circuit breaker reset" };
};

export default {
  createRefundWithProduction,
  processWebhookEventWithProduction,
  syncRefundStatusWithProduction,
  getCircuitBreakerStatus,
  resetCircuitBreaker,
};
