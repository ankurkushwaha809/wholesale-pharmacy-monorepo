import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    username: {
      type: String,
      trim: true,
      default: "",
    },
    userEmail: {
      type: String,
      trim: true,
      default: "",
      lowercase: true,
    },
    sessionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      description: "Unique session identifier derived from JWT token hash",
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      description: "SHA-256 hash of JWT token for secure validation",
    },
    ipAddress: {
      type: String,
      trim: true,
      default: "",
    },
    userAgent: {
      type: String,
      trim: true,
      default: "",
      description: "Browser/client user agent string",
    },
    deviceInfo: {
      browser: { type: String, default: "" },
      browserVersion: { type: String, default: "" },
      os: { type: String, default: "" },
      osVersion: { type: String, default: "" },
      platform: { type: String, default: "" }, // "desktop", "mobile", "tablet"
      deviceType: { type: String, default: "" },
      deviceModel: { type: String, default: "" },
      deviceVendor: { type: String, default: "" },
    },
    location: {
      country: { type: String, default: "" },
      region: { type: String, default: "" },
      city: { type: String, default: "" },
      timezone: { type: String, default: "" },
      latitude: { type: Number, default: null },
      longitude: { type: Number, default: null },
      approximate: { type: Boolean, default: true }, // true if IP-based geolocation
    },
    loginAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    lastActivityAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
      description: "JWT token expiration time; session auto-purges when expired",
    },
    isRevoked: {
      type: Boolean,
      default: false,
      index: true,
      description: "Set to true when admin invalidates session remotely",
    },
    revokedAt: {
      type: Date,
      default: null,
      description: "Timestamp when session was revoked",
    },
    revokedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      description: "Admin user who revoked this session",
    },
    revokeReason: {
      type: String,
      enum: [
        "admin_logout",
        "admin_revoke",
        "admin_revoke_all",
        "admin_password_change",
        "admin_password_reset",
        "security_breach",
        "user_logout",
        "token_expired",
        "manual_revoke",
      ],
      default: "manual_revoke",
    },
  },
  {
    timestamps: true,
    ttl: 604800, // Automatically delete documents 7 days after creation (TTL index)
  }
);

// Index for efficient session cleanup queries
sessionSchema.index({ user: 1, isRevoked: 1, expiresAt: 1 });
sessionSchema.index({ user: 1, lastActivityAt: -1 });

// Compound index for finding active sessions for a user
sessionSchema.index(
  { user: 1, isRevoked: 1, expiresAt: 1 },
  { name: "active_sessions_idx" }
);

// Instance method: mark session as revoked
sessionSchema.methods.revoke = async function (adminId, reason = "manual_revoke") {
  this.isRevoked = true;
  this.revokedAt = new Date();
  this.revokedBy = adminId;
  this.revokeReason = reason;
  return this.save();
};

// Instance method: check if session is still valid
sessionSchema.methods.isValid = function () {
  return (
    !this.isRevoked &&
    new Date(this.expiresAt) > new Date()
  );
};

// Static method: get all active sessions for a user
sessionSchema.statics.getActiveSessions = async function (userId) {
  return this.find({
    user: userId,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  })
    .sort({ lastActivityAt: -1 })
    .lean();
};

// Static method: count active sessions for a user
sessionSchema.statics.countActiveSessions = async function (userId) {
  return this.countDocuments({
    user: userId,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  });
};

// Static method: revoke all sessions for a user (for security lockdown)
sessionSchema.statics.revokeAllUserSessions = async function (userId, adminId, reason) {
  return this.updateMany(
    {
      user: userId,
      isRevoked: false,
    },
    {
      $set: {
        isRevoked: true,
        revokedAt: new Date(),
        revokedBy: adminId,
        revokeReason: reason || "security_breach",
      },
    }
  );
};

// Static method: cleanup expired sessions
sessionSchema.statics.cleanupExpiredSessions = async function () {
  return this.deleteMany({
    expiresAt: { $lt: new Date() },
  });
};

const Session = mongoose.model("Session", sessionSchema);
export default Session;
