import mongoose from "mongoose";

/**
 * WebhookEvent Schema
 * Queue and track Razorpay webhook deliveries for reliability and replay capability
 * Ensures no webhook is lost; provides replay mechanism for debugging
 */
const webhookEventSchema = new mongoose.Schema(
  {
    // Webhook identification
    eventId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    eventType: {
      type: String,
      enum: ["refund.created", "refund.processed", "refund.failed"],
      required: true,
      index: true,
    },

    // Payload
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },

    // Signature verification
    signature: String,
    signatureValid: {
      type: Boolean,
      default: null,
    },

    // Associated refund
    razorpayRefundId: {
      type: String,
      index: true,
    },
    razorpayPaymentId: {
      type: String,
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      index: true,
    },

    // Processing status
    status: {
      type: String,
      enum: ["RECEIVED", "PROCESSING", "PROCESSED", "FAILED", "RETRYING"],
      default: "RECEIVED",
      index: true,
    },
    processedAt: Date,
    processingError: String,

    // Retry mechanism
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
      index: true,
    },
    lastRetryAt: Date,
    retryErrors: [String],

    // Delivery metadata
    receivedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    ipAddress: String,
    userAgent: String,
    processingTime: Number, // milliseconds

    // Idempotency
    isDuplicate: {
      type: Boolean,
      default: false,
    },
    duplicateOfEventId: String,

    // Webhook delivery headers
    deliveryHeaders: mongoose.Schema.Types.Mixed,

    // TTL for cleanup
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
      index: true,
    },
  },
  {
    timestamps: true,
    indexes: [
      { eventId: 1 },
      { eventType: 1, status: 1 },
      { razorpayRefundId: 1, eventType: 1 },
      { orderId: 1, createdAt: -1 },
      { status: 1, nextRetryAt: 1 },
      { receivedAt: -1 },
    ],
  }
);

// TTL index: auto-delete after 90 days
webhookEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const WebhookEvent =
  mongoose.models.WebhookEvent ||
  mongoose.model("WebhookEvent", webhookEventSchema);

export default WebhookEvent;
