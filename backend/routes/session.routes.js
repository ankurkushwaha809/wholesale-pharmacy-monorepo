import express from "express";
import crypto from "crypto";
import mongoose from "mongoose";
import Session from "../model/Session.js";
import User from "../model/User.js";
import { protect } from "../middleware/protect.js";
import { authorizeRoles } from "../middleware/authorize.js";

const router = express.Router();

/**
 * GET /api/sessions/user/:userId
 * Admin only: Get all active sessions for a specific user
 * Response: Array of session objects with device info
 */
router.get("/user/:userId", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const rawIdentifier = String(req.params.userId || "").trim();
    const decodedIdentifier = decodeURIComponent(rawIdentifier);

    let user = null;
    if (mongoose.Types.ObjectId.isValid(decodedIdentifier)) {
      user = await User.findById(decodedIdentifier).select("_id email name phone");
    }

    // Allow admin search by email as well.
    if (!user) {
      user = await User.findOne({ email: decodedIdentifier.toLowerCase() }).select("_id email name phone");
    }

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Get active sessions and full login history for this user.
    const sessions = await Session.getActiveSessions(user._id);
    const allSessions = await Session.find({ user: user._id }).sort({ loginAt: -1 }).lean();
    const formattedAllSessions = allSessions.map((session) => ({
      _id: session._id.toString(),
      userId: String(session.user || user._id || ""),
      username: session.username || user.name || "",
      userEmail: session.userEmail || user.email || "",
      sessionId: session.sessionId,
      loginAt: session.loginAt,
      lastActivityAt: session.lastActivityAt,
      expiresAt: session.expiresAt,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent || "",
      deviceInfo: session.deviceInfo,
      location: session.location,
      isRevoked: !!session.isRevoked,
      revokedAt: session.revokedAt || null,
      revokeReason: session.revokeReason || null,
    }));

    // Format sessions for response
    const formattedSessions = sessions.map((session) => ({
      _id: session._id.toString(),
      userId: String(session.user || user._id || ""),
      username: session.username || user.name || "",
      userEmail: session.userEmail || user.email || "",
      sessionId: session.sessionId,
      loginAt: session.loginAt,
      lastActivityAt: session.lastActivityAt,
      expiresAt: session.expiresAt,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent || "",
      deviceInfo: session.deviceInfo,
      location: session.location,
      isCurrentSession: false, // Can be marked as true if it matches current token
    }));

    return res.status(200).json({
      success: true,
      message: "Active sessions retrieved successfully",
      data: {
        user: {
          _id: user._id,
          email: user.email,
          name: user.name,
          phone: user.phone,
        },
        sessions: formattedSessions,
        allSessions: formattedAllSessions,
        totalLogins: allSessions.length,
        totalActiveSessions: formattedSessions.length,
      },
    });
  } catch (error) {
    console.error("Error fetching user sessions:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve sessions",
      error: error.message,
    });
  }
});

/**
 * GET /api/sessions/my-sessions
 * Authenticated user: Get all their own active sessions
 * Response: Array of session objects
 */
router.get("/my-sessions", protect, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;

    // Get all active sessions for the user
    const sessions = await Session.getActiveSessions(userId);

    const formattedSessions = sessions.map((session) => ({
      _id: session._id.toString(),
      userId: String(session.user || userId || ""),
      username: session.username || req.user?.name || "",
      userEmail: session.userEmail || req.user?.email || "",
      sessionId: session.sessionId,
      loginAt: session.loginAt,
      lastActivityAt: session.lastActivityAt,
      expiresAt: session.expiresAt,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent || "",
      deviceInfo: session.deviceInfo,
      location: session.location,
    }));

    return res.status(200).json({
      success: true,
      message: "Your active sessions retrieved successfully",
      data: {
        sessions: formattedSessions,
        totalActiveSessions: formattedSessions.length,
      },
    });
  } catch (error) {
    console.error("Error fetching user sessions:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve sessions",
      error: error.message,
    });
  }
});

/**
 * POST /api/sessions/revoke/:sessionId
 * Admin only: Revoke a specific session for a user
 * Body: { reason?: string } (optional reason)
 */
router.post("/revoke/:sessionId", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { reason } = req.body;
    const adminId = req.user._id || req.user.id;

    const sessionLookup = [{ sessionId }];
    if (mongoose.Types.ObjectId.isValid(sessionId)) {
      sessionLookup.push({ _id: sessionId });
    }

    const session = await Session.findOne({ $or: sessionLookup });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Session not found",
      });
    }

    if (session.isRevoked) {
      return res.status(400).json({
        success: false,
        message: "Session is already revoked",
      });
    }

    // Revoke the session
    await session.revoke(adminId, reason || "admin_logout");

    return res.status(200).json({
      success: true,
      message: "Session revoked successfully",
      data: {
        sessionId: session.sessionId,
        revokedAt: session.revokedAt,
        revokeReason: session.revokeReason,
      },
    });
  } catch (error) {
    console.error("Error revoking session:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to revoke session",
      error: error.message,
    });
  }
});

/**
 * POST /api/sessions/revoke-all/:userId
 * Admin only: Revoke ALL active sessions for a user (security lockdown)
 * Body: { reason?: string }
 */
router.post("/revoke-all/:userId", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const { userId } = req.params;
    const { reason } = req.body;
    const adminId = req.user._id || req.user.id;

    // Verify user exists
    const user = await User.findById(userId).select("_id email name");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Get count of active sessions before revocation
    const activeSessionsBefore = await Session.countActiveSessions(userId);

    // Revoke all sessions
    const result = await Session.revokeAllUserSessions(
      userId,
      adminId,
      reason || "security_breach"
    );

    return res.status(200).json({
      success: true,
      message: `All ${activeSessionsBefore} active sessions revoked successfully`,
      data: {
        userId: user._id,
        userEmail: user.email,
        sessionsRevoked: result.modifiedCount,
        revokeReason: reason || "security_breach",
      },
    });
  } catch (error) {
    console.error("Error revoking all user sessions:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to revoke all sessions",
      error: error.message,
    });
  }
});

/**
 * POST /api/sessions/delete-history/:userId
 * Admin only: Delete selected session history records for a user.
 * Body: { sessionIds?: string[], deleteAll?: boolean }
 */
router.post("/delete-history/:userId", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const { userId } = req.params;
    const { sessionIds = [], deleteAll = false } = req.body || {};

    const user = await User.findById(userId).select("_id email name");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const query = { user: user._id };

    if (!deleteAll) {
      const validSessionIds = Array.isArray(sessionIds)
        ? sessionIds
            .map((value) => String(value || "").trim())
            .filter((value) => mongoose.Types.ObjectId.isValid(value))
        : [];

      if (validSessionIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: "At least one valid session must be selected",
        });
      }

      query._id = { $in: validSessionIds };
    }

    const result = await Session.deleteMany(query);

    return res.status(200).json({
      success: true,
      message: deleteAll
        ? "All session history deleted successfully"
        : "Selected session history deleted successfully",
      data: {
        userId: user._id,
        userEmail: user.email,
        deletedCount: result.deletedCount || 0,
        deleteAll: Boolean(deleteAll),
      },
    });
  } catch (error) {
    console.error("Error deleting session history:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete session history",
      error: error.message,
    });
  }
});

/**
 * POST /api/sessions/revoke-all-mine
 * User revokes ALL their own sessions (for security after password change)
 * This will revoke ALL sessions including the current one and force re-login
 * Body: { reason?: string }
 */
router.post("/revoke-all-mine", protect, async (req, res) => {
  try {
    const userId = req.user._id || req.user.id;
    const { reason } = req.body;

    // Revoke ALL active sessions for this user for maximum security
    // After password change, all devices must re-authenticate
    const result = await Session.updateMany(
      {
        user: userId,
        isRevoked: false,
      },
      {
        $set: {
          isRevoked: true,
          revokedAt: new Date(),
          revokedBy: userId,
          revokeReason: reason || "admin_password_change",
        },
      }
    );

    console.log(`✅ Admin ${userId} revoked ${result.modifiedCount} session(s) - Reason: ${reason || "admin_password_change"}`);

    return res.status(200).json({
      success: true,
      message: `All ${result.modifiedCount} session(s) revoked successfully for security. Please log in again.`,
      data: {
        sessionsRevoked: result.modifiedCount,
        revokeReason: reason || "admin_password_change",
      },
    });
  } catch (error) {
    console.error("❌ Error revoking all user sessions:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to revoke all sessions",
      error: error.message,
    });
  }
});

/**
 * POST /api/sessions/logout-current
 * Logs out the current session based on the token provided.
 * No sessionId required as it's extracted from req.session.
 */
router.post("/logout-current", protect, async (req, res) => {
  try {
    const session = req.session;
    const userId = req.user._id || req.user.id;

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "No active session found for this token",
      });
    }

    // Revoke the session
    await session.revoke(userId, "user_logout");

    return res.status(200).json({
      success: true,
      message: "Logged out from current session successfully",
      data: {
        sessionId: session.sessionId,
        revokedAt: session.revokedAt,
      },
    });
  } catch (error) {
    console.error("Error in logout-current:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to logout",
      error: error.message,
    });
  }
});

/**
 * UNIFIED LOGOUT ENDPOINT
 * POST /api/sessions/logout/:sessionId
 * 
 * Handles both user self-logout and admin logout with the same API.
 * - User can logout their own session
 * - Admin can logout any user's session
 * - Same revocation logic for both paths
 * 
 * Body: { reason?: string }
 * Response: Consistent message regardless of who triggered logout
 */
router.post("/logout/:sessionId", protect, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { reason } = req.body;
    const requesterId = req.user._id || req.user.id;
    const requesterRole = req.user.role || "user";

    const sessionLookup = [{ sessionId }];
    if (mongoose.Types.ObjectId.isValid(sessionId)) {
      sessionLookup.push({ _id: sessionId });
    }

    const session = await Session.findOne({ $or: sessionLookup });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Session not found",
      });
    }

    if (session.isRevoked) {
      return res.status(400).json({
        success: false,
        message: "Session is already expired",
      });
    }

    // ✅ AUTHORIZATION CHECK: User can only logout their own sessions
    const isOwner = session.user.toString() === requesterId.toString();
    const isAdmin = requesterRole === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: "Unauthorized: Cannot logout another user's session",
      });
    }

    // ✅ REVOCATION: Same logic for both user self-logout and admin logout
    // Determine revoke reason based on who triggered the logout
    const revokeReason = isAdmin && !isOwner ? "admin_logout" : "user_logout";
    const overrideReason = reason || revokeReason;

    // Revoke the session - this immediately marks it as invalid in the database
    await session.revoke(requesterId, overrideReason);

    // ✅ TOKEN EXPIRATION: Additional layer of protection
    // Even if somehow the token validation is bypassed, the session is revoked in DB
    return res.status(200).json({
      success: true,
      message: "Session expired successfully. You have been logged out.",
      data: {
        sessionId: session.sessionId,
        revokedAt: session.revokedAt,
        revokeReason: session.revokeReason,
        expiresAt: session.expiresAt,
      },
    });
  } catch (error) {
    console.error("Error expiring session:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to expire session",
      error: error.message,
    });
  }
});

/**
 * LEGACY ENDPOINT (kept for backward compatibility)
 * DELETE /api/sessions/logout/:sessionId
 * Delegates to unified POST /api/sessions/logout endpoint
 */
router.delete("/logout/:sessionId", protect, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user._id || req.user.id;

    const sessionLookup = [{ sessionId }];
    if (mongoose.Types.ObjectId.isValid(sessionId)) {
      sessionLookup.push({ _id: sessionId });
    }

    const session = await Session.findOne({ $or: sessionLookup });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Session not found",
      });
    }

    // Ensure user can only logout their own sessions
    if (session.user.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: "Unauthorized: Cannot logout another user's session",
      });
    }

    // Revoke the session
    await session.revoke(userId, "user_logout");

    return res.status(200).json({
      success: true,
      message: "Logged out successfully",
      data: {
        sessionId: session.sessionId,
      },
    });
  } catch (error) {
    console.error("Error logging out session:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to logout",
      error: error.message,
    });
  }
});

/**
 * GET /api/sessions/count/:userId
 * Admin only: Get count of active sessions for a user
 */
router.get("/count/:userId", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const { userId } = req.params;

    // Verify user exists
    await User.findById(userId).select("_id");

    const count = await Session.countActiveSessions(userId);

    return res.status(200).json({
      success: true,
      data: {
        userId,
        activeSessionCount: count,
      },
    });
  } catch (error) {
    console.error("Error counting user sessions:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to count sessions",
      error: error.message,
    });
  }
});

/**
 * POST /api/sessions/cleanup
 * Admin only: Cleanup expired sessions (maintenance endpoint)
 */
router.post("/cleanup", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const result = await Session.cleanupExpiredSessions();

    return res.status(200).json({
      success: true,
      message: "Expired sessions cleaned up successfully",
      data: {
        deletedCount: result.deletedCount,
      },
    });
  } catch (error) {
    console.error("Error cleaning up sessions:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to cleanup sessions",
      error: error.message,
    });
  }
});

export default router;
