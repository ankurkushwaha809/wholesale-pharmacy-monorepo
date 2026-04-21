import mongoose from "mongoose";

/**
 * RefundAuditLog Schema
 * Complete audit trail of all refund operations for compliance and debugging
 * Production-level MNC requirements: SOX compliance, forensic investigation capability
 */
const refundAuditLogSchema = new mongoose.Schema(
  {
    // Reference IDs
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    // Refund identifiers
    razorpayRefundId: {
      type: String,
      default: null,
      index: true,
    },
    razorpayPaymentId: {
      type: String,
      default: null,
      index: true,
    },
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },

    // Operation details
    operationType: {
      type: String,
      enum: [
        "REFUND_INITIATED", // Admin clicked "Process Refund"
        "RAZORPAY_CREATED", // Razorpay refund created (webhook)
        "RAZORPAY_PROCESSED", // Refund completed (webhook)
        "RAZORPAY_FAILED", // Refund failed (webhook)
        "STATUS_SYNCED", // Manual sync from API
        "RETRY_ATTEMPTED", // Retry logic triggered
        "IDEMPOTENCY_CACHED", // Duplicate prevented via idempotency key
        "VALIDATION_FAILED", // Pre-check validation failed
        "CIRCUIT_BREAKER_OPEN", // API circuit breaker triggered
        "RECONCILIATION_RUN", // Periodic reconciliation check
      ],
      required: true,
      index: true,
    },

    // Financial data
    refundAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    originalPaymentAmount: {
      type: Number,
      default: 0,
    },
    paymentMethod: {
      type: String,
      enum: ["online", "wallet", "cod", "split"],
      default: null,
    },

    // Status information
    orderPaymentStatus: String,
    orderRefundStatus: String,
    razorpayRefundStatus: {
      type: String,
      enum: ["created", "pending", "processing", "processed", "failed", null],
      default: null,
    },

    // Request/Response tracking
    requestData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      select: false, // Don't load by default (for performance)
    },
    responseData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      select: false, // Don't load by default
    },

    // Error tracking
    errorCode: {
      type: String,
      default: null,
      index: true,
    },
    errorMessage: String,
    errorStack: {
      type: String,
      select: false, // Only load if explicitly requested
    },
    gatewayErrorCode: String,
    gatewayErrorMessage: String,

    // Retry information
    retryCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxRetries: {
      type: Number,
      default: 5,
    },
    nextRetryAt: {
      type: Date,
      default: null,
      index: true,
    },
    lastRetryAt: Date,

    // HTTP metadata
    httpStatusCode: Number,
    httpHeaders: {
      type: mongoose.Schema.Types.Mixed,
      select: false,
    },
    responseTime: {
      type: Number,
      default: 0,
    }, // milliseconds

    // Circuit breaker state
    circuitBreakerState: {
      type: String,
      enum: ["CLOSED", "OPEN", "HALF_OPEN"],
      default: "CLOSED",
    },

    // Timestamps
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    processedAt: Date,
    completedAt: Date,
    webhookReceivedAt: Date,

    // Tags for filtering/analysis
    tags: [String], // e.g., ["high-value", "retry", "gateway-down", "manual-sync"]
    metadata: mongoose.Schema.Types.Mixed, // Custom fields for specific investigations

    // Idempotency tracking
    isIdempotent: {
      type: Boolean,
      default: false,
    },
    idempotentOperationId: String, // Reference to the original operation
  },
  {
    timestamps: true,
    indexes: [
      { orderId: 1, createdAt: -1 },
      { userId: 1, createdAt: -1 },
      { operationType: 1, createdAt: -1 },
      { razorpayRefundId: 1 },
      { idempotencyKey: 1 },
      { nextRetryAt: 1, retryCount: 1 },
      { errorCode: 1, createdAt: -1 },
    ],
  }
);

// TTL index: auto-delete logs after 2 years (compliance requirement)
refundAuditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 63072000 });

const RefundAuditLog =
  mongoose.models.RefundAuditLog ||
  mongoose.model("RefundAuditLog", refundAuditLogSchema);

export default RefundAuditLog;
