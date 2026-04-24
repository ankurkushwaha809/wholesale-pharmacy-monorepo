import crypto from "crypto";
import UAParser from "ua-parser-js";
import Session from "../model/Session.js";
import User from "../model/User.js";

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
    const deviceType = result.device.type || "desktop";

    return {
      browser: result.browser.name || "Unknown",
      browserVersion: result.browser.version || "",
      os: result.os.name || "Unknown",
      osVersion: result.os.version || "",
      platform: deviceType, // "mobile", "tablet", "desktop"
      deviceType,
      deviceModel: result.device.model || "",
      deviceVendor: result.device.vendor || "",
    };
  } catch (error) {
    return {
      browser: "Unknown",
      browserVersion: "",
      os: "Unknown",
      osVersion: "",
      platform: "desktop",
      deviceType: "desktop",
      deviceModel: "",
      deviceVendor: "",
    };
  }
};

const normalizeIp = (ipAddress) => {
  const raw = String(ipAddress || "").trim();
  if (!raw) return "";
  if (raw === "::1") return "127.0.0.1";
  if (raw.startsWith("::ffff:")) return raw.slice(7);
  return raw;
};

const isPublicIp = (ipAddress) => {
  const ip = normalizeIp(ipAddress);
  if (!ip) return false;
  if (ip === "127.0.0.1") return false;
  if (ip === "::1") return false;
  if (ip === "::") return false;
  if (ip.startsWith("10.")) return false;
  if (ip.startsWith("192.168.")) return false;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return false;
  if (ip.startsWith("169.254.")) return false;
  if (/^fc|^fd/i.test(ip)) return false;
  if (/^fe8|^fe9|^fea|^feb/i.test(ip)) return false;
  return true;
};

/**
 * Extract IP address from request
 * Handles proxy headers and direct connections
 * @param {object} req - Express request object
 * @returns {string} IP address
 */
export const getClientIp = (req) => {
  const forwarded = req.headers["x-forwarded-for"];
  const cloudflareIp = req.headers["cf-connecting-ip"];
  const realIp = req.headers["x-real-ip"];
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return cloudflareIp || realIp || req.connection.remoteAddress || "Unknown";
};

/**
 * Approximate location from IP (optional - integrate with IP geolocation service)
 * For now, returns placeholder data
 * @param {string} ipAddress - IP address
 * @returns {object} Location info
 */
export const getLocationFromIp = async (ipAddress) => {
  const normalizedIp = normalizeIp(ipAddress);
  if (!isPublicIp(normalizedIp)) {
    return {
      country: "",
      region: "",
      city: "",
      timezone: "",
      latitude: null,
      longitude: null,
      approximate: true,
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    const response = await fetch(`https://ipapi.co/${encodeURIComponent(normalizedIp)}/json/`, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
      },
    });
    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`Geo lookup failed with status ${response.status}`);
    }

    const data = await response.json();
    return {
      country: String(data?.country_name || "").trim(),
      region: String(data?.region || "").trim(),
      city: String(data?.city || "").trim(),
      timezone: String(data?.timezone || "").trim(),
      latitude: Number.isFinite(Number(data?.latitude)) ? Number(data.latitude) : null,
      longitude: Number.isFinite(Number(data?.longitude)) ? Number(data.longitude) : null,
      approximate: true,
    };
  } catch (_) {
    // Best effort lookup only; do not block login on geo failures.
  }

  return {
    country: "",
    region: "",
    city: "",
    timezone: "",
    latitude: null,
    longitude: null,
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
    const user = await User.findById(userId).select("_id name email").lean();

    const sessionData = {
      user: userId,
      username: String(user?.name || "").trim(),
      userEmail: String(user?.email || "").trim().toLowerCase(),
      sessionId,
      tokenHash,
      expiresAt,
    };

    if (req) {
      sessionData.ipAddress = getClientIp(req);
      sessionData.userAgent = req.headers["user-agent"] || "";
      sessionData.deviceInfo = parseDeviceInfo(req.headers["user-agent"] || "");

      sessionData.location = await getLocationFromIp(sessionData.ipAddress);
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
        username: String(user?.name || "").trim(),
        userEmail: String(user?.email || "").trim().toLowerCase(),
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
        update.location = await getLocationFromIp(update.ipAddress);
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
