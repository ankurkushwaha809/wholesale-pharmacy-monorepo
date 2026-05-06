import jwt from "jsonwebtoken";
import crypto from "crypto";
import User from "../model/User.js";
import Session from "../model/Session.js";

/**
 * ============================================================================
 * COMPREHENSIVE TOKEN EXPIRATION & SESSION VALIDATION MIDDLEWARE
 * ============================================================================
 * 
 * This middleware implements MULTIPLE LAYERS of security to ensure:
 * 1. Tokens are invalidated when password changes
 * 2. Sessions are revoked both manually and by admin
 * 3. Both user self-logout and admin logout use consistent logic
 * 
 * EXPIRATION TRIGGERS:
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * 
 * 1. PASSWORD CHANGE (ALL TOKENS EXPIRE):
 *    - When password is changed, user.passwordChangedAt is set
 *    - All JWTs issued BEFORE passwordChangedAt are rejected
 *    - Independent of session revocation (extra layer of protection)
 *    - Applies to: /auth/admin/password, /password-reset/complete, etc.
 * 
 * 2. MANUAL USER LOGOUT (CURRENT SESSION EXPIRES):
 *    - User calls POST /api/sessions/logout/:sessionId
 *    - Session marked isRevoked=true in database
 *    - Next API call with that token is rejected by session validation check
 * 
 * 3. ADMIN LOGOUT (TARGETED SESSION EXPIRES):
 *    - Admin calls POST /api/sessions/logout/:sessionId
 *    - Admin revoke: revokeReason="admin_logout"
 *    - Session marked isRevoked=true in database
 *    - Different revokeReason allows tracking admin actions
 * 
 * 4. ADMIN REVOKE ALL (ALL SESSIONS EXPIRE):
 *    - Admin calls POST /api/sessions/revoke-all/:userId
 *    - ALL active sessions for user marked isRevoked=true
 *    - User forced to re-login on ALL devices
 *    - revokeReason="security_breach" or custom reason
 * 
 * VALIDATION FLOW (per API request):
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * 
 *   Request comes in with JWT token
 *       ↓
 *   JWT.verify() - Check token signature & expiration
 *       ↓ (if valid)
 *   passwordChangedAt check - Reject if JWT issued BEFORE password change
 *       ↓ (if passed)
 *   Account blocking check - Reject if user.isBlocked
 *       ↓ (if passed)
 *   Session revocation check - Reject if session.isRevoked in database
 *       ↓ (if passed)
 *   Request allowed to proceed
 * 
 * CONSISTENCY GUARANTEE:
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * 
 * Both POST /api/sessions/logout/:sessionId (user) and 
 * POST /api/sessions/logout/:sessionId (admin) use the SAME:
 *   - Session.revoke() method
 *   - Revocation validation logic
 *   - Response format
 * 
 * Difference: revokeReason tracks WHO revoked it (user vs admin)
 * ============================================================================
 */
export const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization?.startsWith("Bearer")) {
    token = req.headers.authorization.split(" ")[1];

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = await User.findById(decoded.id).select("-password");
      if (!req.user) {
        return res.status(401).json({ message: "User not found" });
      }

      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      // LAYER 1: PASSWORD CHANGE DETECTION
      // Invalidates ALL tokens issued BEFORE password was changed
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      if (req.user.passwordChangedAt) {
        const passwordChangedAtSec = Math.floor(new Date(req.user.passwordChangedAt).getTime() / 1000);
        const tokenIssuedAtSec = Number(decoded?.iat || 0);
        
        // Token issued before password change = expired token
        if (tokenIssuedAtSec > 0 && tokenIssuedAtSec < passwordChangedAtSec) {
          return res.status(401).json({
            message: "Your password was changed. Please log in again.",
            reason: "password_changed",
            code: "TOKEN_EXPIRED_PASSWORD_CHANGE",
          });
        }
      }

      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      // LAYER 2: ACCOUNT BLOCKING
      // Prevents access if account is locked by admin
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      if (req.user.isBlocked) {
        const reason = String(req.user.blockReason || "").trim();
        return res.status(403).json({
          message: reason
            ? `Your account is blocked. Reason: ${reason}. Please contact support.`
            : "Your account is blocked. Please contact support.",
          code: "ACCOUNT_BLOCKED",
        });
      }

      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      // LAYER 3: SESSION REVOCATION CHECK
      // Validates that the session hasn't been revoked by user or admin
      // Covers: manual logout, admin logout, password change session revoke
      // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const session = await Session.findOne({
        user: req.user._id,
        tokenHash: tokenHash,
      });

      // Session not found OR session is revoked
      if (!session || session.isRevoked) {
        if (!session) {
          // Session might have been deleted due to TTL expiration (7 days)
          return res.status(401).json({
            message: "Session expired. Please log in again.",
            reason: "session_expired",
            code: "SESSION_NOT_FOUND",
          });
        }

        // Session exists but is revoked (logout by user or admin)
        return res.status(401).json({
          message: "Your session has been logged out. Please log in again.",
          reason: session.revokeReason || "admin_password_change",
          code: "SESSION_REVOKED",
          revokedAt: session.revokedAt,
        });
      }

      const requestIp =
        String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
        String(req.headers["x-real-ip"] || "").trim() ||
        String(req.connection?.remoteAddress || "").trim();
      const requestUserAgent = String(req.headers["user-agent"] || "").trim();

      await Session.updateOne(
        { _id: session._id },
        {
          $set: {
            lastActivityAt: new Date(),
            ...(requestIp ? { ipAddress: requestIp } : {}),
            ...(requestUserAgent ? { userAgent: requestUserAgent } : {}),
          },
        }
      );

      // ✅ All checks passed - token and session are valid
      req.session = session;
      next();
    } catch (error) {
      console.error("[AUTH] Token Verification Error:", error.message, "Token:", token?.substring(0, 10) + "...");
      return res.status(401).json({ 
        message: "Not authorized, token failed",
        code: "TOKEN_VERIFICATION_FAILED",
      });
    }

  } else {
    return res.status(401).json({ 
      message: "Not authorized, no token",
      code: "NO_TOKEN_PROVIDED",
    });
  }
};
