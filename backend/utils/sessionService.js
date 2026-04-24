import crypto from "crypto";
import UAParser from "ua-parser-js";
import Session from "../model/Session.js";

/**
 * Generate a secure session ID from JWT token
 * @param {string} token - JWT token
 * @returns {string} Unique session ID
 */
export const generateSessionId = (token) => {
  return crypto.randomBytes(16).toString("hex");
};

/**
 * Generate a SHA-256 hash of the JWT token
 * @param {string} token - JWT token
 * @returns {string} SHA-256 hash
 */
export const hashToken = (token) => {
  return crypto.createHash("sha256").update(token).digest("hex");
};

/**
 * Parse user agent to extract device info
 * @param {string} userAgent - User agent string from request
 * @returns {object} Parsed device info
 */
export const parseDeviceInfo = (userAgent) => {
  try {
    const parser = new UAParser(userAgent);
    const result = parser.getResult();

    return {
      browser: result.browser.name || "Unknown",
      os: result.os.name || "Unknown",
      platform: result.device.type || "desktop", // "mobile", "tablet", "desktop"
    };
  } catch (error) {
    return {
      browser: "Unknown",
      os: "Unknown",
      platform: "desktop",
    };
  }
};

/**
 * Extract IP address from request
 * Handles proxy headers and direct connections
 * @param {object} req - Express request object
 * @returns {string} IP address
 */
export const getClientIp = (req) => {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return req.headers["x-real-ip"] || req.connection.remoteAddress || "Unknown";
};

/**
 * Approximate location from IP (optional - integrate with IP geolocation service)
 * For now, returns placeholder data
 * @param {string} ipAddress - IP address
 * @returns {object} Location info
 */
export const getLocationFromIp = async (ipAddress) => {
  // TODO: Integrate with ip-geolocation service (MaxMind, IPStack, etc.)
  // For now, return empty location
  return {
    country: "",
    city: "",
    approximate: true,
  };
};

/**
 * Create a new session record when user logs in
 * @param {string} userId - User ID
 * @param {string} token - JWT token
 * @param {number} tokenExpirySeconds - Token expiry in seconds (default 604800 = 7 days)
 * @param {object} req - Express request object
 * @returns {object} Created session document
 */
export const createSession = async (userId, token, tokenExpirySeconds = 604800, req = null) => {
  try {
    const sessionId = generateSessionId(token);
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + tokenExpirySeconds * 1000);

    const sessionData = {
      user: userId,
      sessionId,
      tokenHash,
      expiresAt,
    };

    if (req) {
      sessionData.ipAddress = getClientIp(req);
      sessionData.userAgent = req.headers["user-agent"] || "";
      sessionData.deviceInfo = parseDeviceInfo(req.headers["user-agent"] || "");

      // Optional: Get location from IP
      // sessionData.location = await getLocationFromIp(sessionData.ipAddress);
      sessionData.location = {
        country: "",
        city: "",
        approximate: true,
      };
    }

    const session = await Session.create(sessionData);
    return session;
  } catch (error) {
    // If tokenHash already exists (rare race or same token issued), revive/update that session.
    if (Number(error?.code) === 11000) {
      const tokenHash = hashToken(token);
      const expiresAt = new Date(Date.now() + tokenExpirySeconds * 1000);

      const update = {
        user: userId,
        expiresAt,
        isRevoked: false,
        revokedAt: null,
        revokedBy: null,
        revokeReason: "manual_revoke",
        lastActivityAt: new Date(),
      };

      if (req) {
        update.ipAddress = getClientIp(req);
        update.userAgent = req.headers["user-agent"] || "";
        update.deviceInfo = parseDeviceInfo(req.headers["user-agent"] || "");
      }

      const revivedSession = await Session.findOneAndUpdate(
        { tokenHash },
        { $set: update },
        { new: true }
      );

      if (revivedSession) {
        return revivedSession;
      }
    }

    console.error("Error creating session:", error);
    throw new Error("Failed to create session: " + error.message);
  }
};

/**
 * Verify if a token's session is still valid
 * @param {string} token - JWT token
 * @param {string} userId - User ID to verify against
 * @returns {boolean} true if session is valid
 */
export const isSessionValid = async (token, userId) => {
  try {
    const tokenHash = hashToken(token);
    const session = await Session.findOne({
      tokenHash,
      user: userId,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    });

    if (!session) {
      return false;
    }

    // Update last activity
    session.lastActivityAt = new Date();
    await session.save();

    return true;
  } catch (error) {
    console.error("Error validating session:", error);
    return false;
  }
};

/**
 * Revoke a session by token
 * @param {string} token - JWT token
 * @returns {object} Revoked session or null
 */
export const revokeSessionByToken = async (token) => {
  try {
    const tokenHash = hashToken(token);
    const session = await Session.findOne({ tokenHash });

    if (!session) {
      return null;
    }

    if (!session.isRevoked) {
      await session.revoke(session.user, "token_revoked");
    }

    return session;
  } catch (error) {
    console.error("Error revoking session by token:", error);
    throw new Error("Failed to revoke session: " + error.message);
  }
};

/**
 * Update session last activity timestamp
 * @param {string} token - JWT token
 */
export const updateSessionActivity = async (token) => {
  try {
    const tokenHash = hashToken(token);
    await Session.updateOne(
      { tokenHash },
      { lastActivityAt: new Date() }
    );
  } catch (error) {
    console.error("Error updating session activity:", error);
    // Don't throw - this is non-critical
  }
};

export default {
  generateSessionId,
  hashToken,
  parseDeviceInfo,
  getClientIp,
  getLocationFromIp,
  createSession,
  isSessionValid,
  revokeSessionByToken,
  updateSessionActivity,
};
