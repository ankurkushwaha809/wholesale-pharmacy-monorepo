import jwt from "jsonwebtoken";
import crypto from "crypto";
import User from "../model/User.js";
import Session from "../model/Session.js";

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

      // Invalidate tokens issued before a password change.
      if (req.user.passwordChangedAt) {
        const passwordChangedAtSec = Math.floor(new Date(req.user.passwordChangedAt).getTime() / 1000);
        const tokenIssuedAtSec = Number(decoded?.iat || 0);
        if (tokenIssuedAtSec > 0 && tokenIssuedAtSec < passwordChangedAtSec) {
          return res.status(401).json({
            message: "Password was changed. Please log in again.",
            reason: "password_changed",
          });
        }
      }

      if (req.user.isBlocked) {
        const reason = String(req.user.blockReason || "").trim();
        return res.status(403).json({
          message: reason
            ? `Your account is blocked. Reason: ${reason}. Please contact support.`
            : "Your account is blocked. Please contact support.",
        });
      }

      // ✅ NEW: Check if this session has been revoked for security
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const session = await Session.findOne({
        user: req.user._id,
        tokenHash: tokenHash,
      });

      if (session && session.isRevoked) {
        return res.status(401).json({
          message: "Your session has been revoked. Please log in again.",
          reason: session.revokeReason || "admin_password_change",
        });
      }

      next();
    } catch (error) {
      return res.status(401).json({ message: "Not authorized, token failed" });
    }
  } else {
    return res.status(401).json({ message: "Not authorized, no token" });
  }
};
