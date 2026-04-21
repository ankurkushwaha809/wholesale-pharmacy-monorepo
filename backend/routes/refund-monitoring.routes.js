/**
 * Production Refund Monitoring Endpoints
 * Admin-only routes for monitoring system health, viewing audit logs, and managing circuit breaker
 */

import express from "express";
import { protect } from "../middleware/protect.js";
import { authorizeRoles } from "../middleware/authorize.js";
import RefundAuditLog from "../models/RefundAuditLog.js";
import WebhookEvent from "../models/WebhookEvent.js";
import {
  getCircuitBreakerStatus,
  resetCircuitBreaker,
} from "../services/refundService.production.js";

const router = express.Router();

/**
 * GET /api/refund-monitoring/audit-logs
 * View refund audit logs with filtering
 */
router.get(
  "/audit-logs",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const {
        orderId,
        userId,
        operationType,
        errorCode,
        limit = 50,
        skip = 0,
        sortBy = "createdAt",
        sortOrder = -1,
      } = req.query;

      const filter = {};
      if (orderId) filter.orderId = orderId;
      if (userId) filter.userId = userId;
      if (operationType) filter.operationType = operationType;
      if (errorCode) filter.errorCode = errorCode;

      const logs = await RefundAuditLog.find(filter)
        .sort({ [sortBy]: parseInt(sortOrder) })
        .limit(parseInt(limit))
        .skip(parseInt(skip))
        .select("-requestData -responseData -errorStack") // Exclude large fields by default
        .lean();

      const total = await RefundAuditLog.countDocuments(filter);

      res.json({
        success: true,
        data: logs,
        pagination: {
          total,
          skip: parseInt(skip),
          limit: parseInt(limit),
          pages: Math.ceil(total / parseInt(limit)),
        },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

/**
 * GET /api/refund-monitoring/audit-logs/:auditLogId
 * View detailed audit log (includes request/response bodies)
 */
router.get(
  "/audit-logs/:auditLogId",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const log = await RefundAuditLog.findById(req.params.auditLogId);

      if (!log) {
        return res.status(404).json({
          success: false,
          error: "Audit log not found",
        });
      }

      res.json({
        success: true,
        data: log,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

/**
 * GET /api/refund-monitoring/webhook-events
 * View webhook events with status filtering
 */
router.get(
  "/webhook-events",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const {
        eventType,
        status,
        orderId,
        limit = 50,
        skip = 0,
      } = req.query;

      const filter = {};
      if (eventType) filter.eventType = eventType;
      if (status) filter.status = status;
      if (orderId) filter.orderId = orderId;

      const events = await WebhookEvent.find(filter)
        .sort({ receivedAt: -1 })
        .limit(parseInt(limit))
        .skip(parseInt(skip))
        .select("-payload -deliveryHeaders") // Exclude large fields
        .lean();

      const total = await WebhookEvent.countDocuments(filter);

      // Count by status
      const statusCounts = await WebhookEvent.aggregate([
        { $match: filter },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]);

      res.json({
        success: true,
        data: events,
        statusCounts: Object.fromEntries(
          statusCounts.map((sc) => [sc._id, sc.count])
        ),
        pagination: {
          total,
          skip: parseInt(skip),
          limit: parseInt(limit),
          pages: Math.ceil(total / parseInt(limit)),
        },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

/**
 * GET /api/refund-monitoring/webhook-events/:eventId
 * View detailed webhook event (includes full payload)
 */
router.get(
  "/webhook-events/:eventId",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const event = await WebhookEvent.findOne({
        eventId: req.params.eventId,
      });

      if (!event) {
        return res.status(404).json({
          success: false,
          error: "Webhook event not found",
        });
      }

      res.json({
        success: true,
        data: event,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

/**
 * POST /api/refund-monitoring/webhook-events/:eventId/retry
 * Manually retry a failed webhook
 */
router.post(
  "/webhook-events/:eventId/retry",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const event = await WebhookEvent.findOne({
        eventId: req.params.eventId,
      });

      if (!event) {
        return res.status(404).json({
          success: false,
          error: "Webhook event not found",
        });
      }

      if (event.retryCount >= event.maxRetries) {
        return res.status(400).json({
          success: false,
          error: `Maximum retries (${event.maxRetries}) exceeded`,
        });
      }

      // Reset status to RECEIVED for reprocessing
      event.status = "RECEIVED";
      event.processingError = null;
      event.retryCount++;
      event.lastRetryAt = new Date();
      event.nextRetryAt = null;

      await event.save();

      res.json({
        success: true,
        message: "Webhook queued for retry",
        data: { retryCount: event.retryCount },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

/**
 * GET /api/refund-monitoring/stats
 * Get refund operation statistics
 */
router.get(
  "/stats",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const { days = 30 } = req.query;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - parseInt(days));

      const stats = await RefundAuditLog.aggregate([
        {
          $match: {
            createdAt: { $gte: startDate },
          },
        },
        {
          $group: {
            _id: "$operationType",
            count: { $sum: 1 },
            totalAmount: {
              $sum: "$refundAmount",
            },
            failureCount: {
              $sum: { $cond: ["$errorCode", 1, 0] },
            },
          },
        },
        {
          $sort: { count: -1 },
        },
      ]);

      const errorStats = await RefundAuditLog.aggregate([
        {
          $match: {
            createdAt: { $gte: startDate },
            errorCode: { $ne: null },
          },
        },
        {
          $group: {
            _id: "$errorCode",
            count: { $sum: 1 },
          },
        },
        {
          $sort: { count: -1 },
        },
        {
          $limit: 10,
        },
      ]);

      const totalRefunds = await RefundAuditLog.aggregate([
        {
          $match: {
            createdAt: { $gte: startDate },
            operationType: "REFUND_INITIATED",
          },
        },
        {
          $group: {
            _id: null,
            totalAmount: { $sum: "$refundAmount" },
            successCount: {
              $sum: {
                $cond: [{ $eq: ["$errorCode", null] }, 1, 0],
              },
            },
            failureCount: {
              $sum: {
                $cond: ["$errorCode", 1, 0],
              },
            },
            avgAmount: {
              $avg: "$refundAmount",
            },
          },
        },
      ]);

      res.json({
        success: true,
        data: {
          period: `Last ${days} days`,
          operationStats: stats,
          topErrors: errorStats,
          refundSummary: totalRefunds[0] || {
            totalAmount: 0,
            successCount: 0,
            failureCount: 0,
            avgAmount: 0,
          },
        },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

/**
 * GET /api/refund-monitoring/health
 * Get system health status (circuit breaker, rate limiter)
 */
router.get(
  "/health",
  protect,
  authorizeRoles("admin"),
  (req, res) => {
    try {
      const status = getCircuitBreakerStatus();

      res.json({
        success: true,
        data: {
          ...status,
          systemHealthy: status.refundAPI.state === "CLOSED",
          timestamp: new Date().toISOString(),
        },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

/**
 * POST /api/refund-monitoring/circuit-breaker/reset
 * Reset circuit breaker (admin only, emergency only)
 */
router.post(
  "/circuit-breaker/reset",
  protect,
  authorizeRoles("admin"),
  (req, res) => {
    try {
      const result = resetCircuitBreaker();

      // Audit log the reset
      console.log(
        `[ADMIN_ACTION] Circuit breaker reset by ${req.user._id} at ${new Date().toISOString()}`
      );

      res.json({
        success: true,
        ...result,
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

/**
 * GET /api/refund-monitoring/failed-refunds
 * Get list of failed refunds that need manual intervention
 */
router.get(
  "/failed-refunds",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const { limit = 20, skip = 0 } = req.query;

      const failedRefunds = await RefundAuditLog.find({
        operationType: "REFUND_INITIATED",
        errorCode: { $ne: null },
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }, // Last 24 hours
      })
        .sort({ createdAt: -1 })
        .limit(parseInt(limit))
        .skip(parseInt(skip))
        .select(
          "orderId userId refundAmount errorCode errorMessage createdAt retryCount"
        )
        .lean();

      const total = await RefundAuditLog.countDocuments({
        operationType: "REFUND_INITIATED",
        errorCode: { $ne: null },
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      });

      res.json({
        success: true,
        data: failedRefunds,
        pagination: {
          total,
          skip: parseInt(skip),
          limit: parseInt(limit),
        },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error.message,
      });
    }
  }
);

export default router;
