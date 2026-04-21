import mongoose from "mongoose";

/**
 * IdempotencyCache Schema
 * Stores request hashes to prevent duplicate refund creation
 * Critical for production: prevents accidental double-refunds from network retries
 */
const idempotencyCacheSchema = new mongoose.Schema(
  {
    // Idempotency key (from request header or derived)
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    // Identify the operation
    operationType: {
      type: String,
      enum: ["REFUND_CREATION", "WEBHOOK_PROCESSING"],
      required: true,
    },

    // Request hash (to detect request content tampering)
    requestHash: {
      type: String,
      required: true,
      index: true,
    },

    // References
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      index: true,
    },
    razorpayRefundId: {
      type: String,
      index: true,
    },

    // Response to return on duplicate requests
    cachedResponse: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    httpStatusCode: {
      type: Number,
      required: true,
    },

    // Metadata
    userAgent: String,
    ipAddress: String,
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },

    // Timestamps
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },

    // Expiration: idempotency keys valid for 24 hours
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
      index: true,
    },

    // Usage tracking
    retrievalCount: {
      type: Number,
      default: 0,
    },
    lastRetrievedAt: Date,

    metadata: mongoose.Schema.Types.Mixed,
  },
  {
    timestamps: true,
    indexes: [
      { idempotencyKey: 1 },
      { orderId: 1, operationType: 1 },
      { createdAt: -1 },
    ],
  }
);

// TTL index: auto-delete after 24 hours
idempotencyCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const IdempotencyCache =
  mongoose.models.IdempotencyCache ||
  mongoose.model("IdempotencyCache", idempotencyCacheSchema);

export default IdempotencyCache;
