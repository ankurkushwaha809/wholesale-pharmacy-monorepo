import express from "express";
import multer from "multer";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import User from "../model/User.js";
import Session from "../model/Session.js";
import Agent from "../model/Agent.js";
import Otp from "../model/Otp.js";
import SignupOtpQuota from "../model/SignupOtpQuota.js";
import AdminOtp from "../model/AdminOtp.js";
import DeletedUserHistory from "../model/DeletedUserHistory.js";
import { protect } from "../middleware/protect.js";
import { authorizeRoles } from "../middleware/authorize.js";
import { requireAgent } from "../middleware/requireAgent.js";
import { sendOtpSms } from "../utils/smsService.js";
import { sendEmail } from "../utils/mailer.js";
import { uploadFileToCloudinary } from "../utils/cloudinaryUpload.js";
import { deleteCloudinaryAssetByUrl } from "../utils/cloudinaryUpload.js";
import { createSession } from "../utils/sessionService.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = express.Router();

// Multer config for KYC uploads
const kycDir = "uploads/kyc";
if (!fs.existsSync("uploads")) fs.mkdirSync("uploads", { recursive: true });
if (!fs.existsSync(kycDir)) fs.mkdirSync(kycDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, kycDir),
  filename: (req, file, cb) => {
    const raw = file.originalname || "";
    const ext = path.extname(raw) || ".pdf";
    const name = `${Date.now()}-${crypto.randomInt(1000, 9999)}${ext}`;
    cb(null, name);
  },
});
const KYC_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const KYC_ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);
const upload = multer({
  storage,
  limits: {
    fileSize: KYC_MAX_FILE_SIZE_BYTES,
    files: 12,
  },
  fileFilter: (req, file, cb) => {
    if (KYC_ALLOWED_MIME_TYPES.has(String(file.mimetype || "").toLowerCase())) {
      return cb(null, true);
    }
    return cb(
      new Error("Only PDF, JPG, and PNG files are allowed for KYC uploads"),
    );
  },
});

const generateToken = (payload, expiresIn = "7d") =>
  jwt.sign(payload, process.env.JWT_SECRET, { expiresIn });

const normalizeEmail = (value) =>
  String(value || "")
    .trim()
    .toLowerCase();
const normalizePhone = (value) => String(value || "").trim();
const isSmsConfigError = (errorMessage) =>
  /credentials not configured|not configured/i.test(String(errorMessage || ""));
const isNonProduction = () => process.env.NODE_ENV !== "production";
const PRIMARY_ADMIN_EMAIL = normalizeEmail(
  process.env.PRIMARY_ADMIN_EMAIL || "",
);
if (process.env.NODE_ENV === "production" && !PRIMARY_ADMIN_EMAIL) {
  console.warn(
    "[AUTH] PRIMARY_ADMIN_EMAIL is not set; using oldest admin fallback for primary admin detection.",
  );
}
const ADMIN_SECURITY_QUESTION_OPTIONS = [
  "What was the name of your first school?",
  "What is your mother's maiden name?",
  "What was your childhood nickname?",
  "What is the name of your best friend from childhood?",
  "What was the make/model of your first vehicle?",
  "In which city were you born?",
  "What is your favorite teacher's name?",
  "What was your first job?",
  "What is your favorite movie?",
  "What is the name of your first pet?",
];
const GST_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCOUNT_NUMBER_REGEX = /^[0-9]{9,18}$/;
const SIGNUP_OTP_VALIDITY_MS = 10 * 60 * 1000;
const SIGNUP_OTP_RESEND_LIMIT = 4;
const SIGNUP_OTP_COOLDOWN_MS = 30 * 1000;
const SIGNUP_OTP_MAX_SENDS_PER_DAY = SIGNUP_OTP_RESEND_LIMIT + 1;
const INDIA_TIME_ZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const KYC_DOCUMENT_FIELDS = [
  "aadharDoc",
  "aadharBackDoc",
  "drugLicenseDoc",
  "gstDoc",
  "panDoc",
  "shopImage",
  "cancelChequeDoc",
];

const buildKycDocumentsSnapshot = (entity) =>
  KYC_DOCUMENT_FIELDS.reduce((acc, field) => {
    acc[field] = String(entity?.[field] || "").trim();
    return acc;
  }, {});

const recordKycHistory = async ({
  user,
  status,
  event,
  rejectionReason = "",
  changedBy = null,
}) => {
  if (!user) return;
  user.kycHistory = Array.isArray(user.kycHistory) ? user.kycHistory : [];
  user.kycHistory.push({
    status,
    event,
    rejectionReason: String(rejectionReason || "").trim(),
    changedBy: changedBy || undefined,
    changedAt: new Date(),
    documents: buildKycDocumentsSnapshot(user),
  });
};

const stripPassword = (user) => {
  const userObj = user.toObject();
  delete userObj.password;
  return userObj;
};

const getIstDateKey = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

const getNextIstMidnight = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: INDIA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const map = Object.fromEntries(
    parts.map((entry) => [entry.type, entry.value]),
  );
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const midnightUtcMs =
    Date.UTC(year, month - 1, day + 1, 0, 0, 0) - IST_OFFSET_MS;
  return new Date(midnightUtcMs);
};

const formatIstDateTime = (date) =>
  `${new Intl.DateTimeFormat("en-IN", {
    timeZone: INDIA_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date)} IST`;

const isPrimaryAdminEmail = (email) =>
  Boolean(PRIMARY_ADMIN_EMAIL) && normalizeEmail(email) === PRIMARY_ADMIN_EMAIL;
const isPrimaryAdminUser = (user) =>
  String(user?.role || "").toLowerCase() === "admin" &&
  (Boolean(user?.isPrimaryAdmin) || isPrimaryAdminEmail(user?.email));
const ensurePrimaryAdminUser = async () => {
  let primaryAdmin = await User.findOne({
    role: "admin",
    isPrimaryAdmin: true,
  });
  if (primaryAdmin) return primaryAdmin;

  primaryAdmin = PRIMARY_ADMIN_EMAIL
    ? await User.findOne({ role: "admin", email: PRIMARY_ADMIN_EMAIL })
    : null;
  if (primaryAdmin) {
    primaryAdmin.isPrimaryAdmin = true;
    await primaryAdmin.save();
    return primaryAdmin;
  }

  // Fallback recovery: if no primary is configured, promote the oldest admin.
  primaryAdmin = await User.findOne({ role: "admin" }).sort({ createdAt: 1 });
  if (primaryAdmin) {
    primaryAdmin.isPrimaryAdmin = true;
    await primaryAdmin.save();
  }
  return primaryAdmin;
};
const hasPrimaryAdminAccess = async (user) => {
  if (isPrimaryAdminUser(user)) return true;
  const primaryAdmin = await ensurePrimaryAdminUser();
  return String(primaryAdmin?._id || "") === String(user?._id || "");
};
const getPrimaryAdminEmail = async () => {
  const primaryAdmin = await ensurePrimaryAdminUser();
  return normalizeEmail(primaryAdmin?.email || PRIMARY_ADMIN_EMAIL || "");
};
const hashValue = (value) =>
  crypto
    .createHash("sha256")
    .update(String(value || ""))
    .digest("hex");

const sendAdminEmailOtp = async ({ to, otp, subject, messagePrefix }) => {
  const text = `${messagePrefix} ${otp}. It expires in 10 minutes.`;
  const html = `<p>${messagePrefix} <strong>${otp}</strong>.</p><p>This code expires in 10 minutes.</p>`;
  return sendEmail({ to, subject, text, html });
};

const createAdminOtp = async ({ email, destination, purpose, meta = {} }) => {
  const otp = crypto.randomInt(100000, 999999).toString();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await AdminOtp.findOneAndUpdate(
    { email, destination, purpose },
    {
      email,
      destination,
      purpose,
      otpHash: hashValue(otp),
      expiresAt,
      meta,
      verifiedAt: null,
    },
    { upsert: true, new: true },
  );
  return otp;
};

const verifyAdminOtp = async ({ email, destination, purpose, otp }) => {
  const otpDoc = await AdminOtp.findOne({ email, destination, purpose });
  if (!otpDoc) return { ok: false, message: "Invalid or expired code" };
  if (new Date() > otpDoc.expiresAt) {
    await AdminOtp.deleteOne({ _id: otpDoc._id });
    return { ok: false, message: "Code has expired" };
  }
  if (otpDoc.otpHash !== hashValue(otp)) {
    return { ok: false, message: "Invalid or expired code" };
  }
  otpDoc.verifiedAt = new Date();
  await otpDoc.save();
  return { ok: true, otpDoc };
};

// ----------------------
// 1. SEND OTP (phone only, optional signup duplicate check)
// ----------------------
router.post("/send-otp", async (req, res) => {
  try {
    const { phone, purpose } = req.body;
    if (!phone || !String(phone).trim())
      return res.status(400).json({ message: "Phone number is required" });

    const normalizedPhone = normalizePhone(phone);
    const normalizedPurpose = String(purpose || "")
      .trim()
      .toLowerCase();
    const isSignupPurpose = normalizedPurpose === "signup";
    const now = new Date();
    const todayIstDateKey = getIstDateKey(now);
    let sendCountToday = 0;
    let resendCount = 0;
    let resendRemaining = SIGNUP_OTP_RESEND_LIMIT;

    if (isSignupPurpose) {
      const digitsOnly = String(normalizedPhone).replace(/\D/g, "");
      const phoneCandidates = new Set([normalizedPhone, digitsOnly]);
      if (digitsOnly.length === 10) {
        phoneCandidates.add(`91${digitsOnly}`);
        phoneCandidates.add(`+91${digitsOnly}`);
      }

      const existingPhoneUser = await User.findOne({
        phone: { $in: Array.from(phoneCandidates).filter(Boolean) },
      })
        .select("_id")
        .lean();
      if (existingPhoneUser) {
        return res.status(400).json({ message: "Phone already exists" });
      }
    }

    if (normalizedPurpose === "login") {
      const existingUser = await User.findOne({ phone: normalizedPhone });
      if (!existingUser) {
        return res.status(404).json({
          message: "Number not registered. Please sign up.",
          code: "NOT_REGISTERED",
        });
      }
    }

    const quotaDoc = await SignupOtpQuota.findOne({ phone: normalizedPhone })
      .select("quotaDate sendCount lastSentAt")
      .lean();
    const isSameIstDay = quotaDoc?.quotaDate === todayIstDateKey;
    sendCountToday = isSameIstDay ? Number(quotaDoc?.sendCount || 0) : 0;
    resendCount = Math.max(0, sendCountToday - 1);
    resendRemaining = Math.max(0, SIGNUP_OTP_RESEND_LIMIT - resendCount);

    const isTestNumber =
      normalizedPhone === "9999999999" || normalizedPhone === "+919999999999";

    if (!isTestNumber && sendCountToday >= SIGNUP_OTP_MAX_SENDS_PER_DAY) {
      const nextResetAt = getNextIstMidnight(now);
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((nextResetAt.getTime() - now.getTime()) / 1000),
      );
      const nextResetAtIst = formatIstDateTime(nextResetAt);
      return res.status(429).json({
        message: `OTP limit reached (5 per day). Try again after ${nextResetAtIst}.`,
        resendCount,
        resendRemaining: 0,
        maxResends: SIGNUP_OTP_RESEND_LIMIT,
        nextResetAtUtc: nextResetAt.toISOString(),
        nextResetAtIst,
        retryAfterSeconds,
        otpValiditySeconds: Math.floor(SIGNUP_OTP_VALIDITY_MS / 1000),
        resendCooldownSeconds: Math.floor(SIGNUP_OTP_COOLDOWN_MS / 1000),
      });
    }

    if (!isTestNumber && sendCountToday > 0 && quotaDoc?.lastSentAt) {
      const cooldownLeftMs =
        SIGNUP_OTP_COOLDOWN_MS -
        (Date.now() - new Date(quotaDoc.lastSentAt).getTime());
      if (cooldownLeftMs > 0) {
        const retryAfterSeconds = Math.ceil(cooldownLeftMs / 1000);
        return res.status(429).json({
          message: `Please wait ${retryAfterSeconds}s before requesting again.`,
          resendCount,
          resendRemaining,
          maxResends: SIGNUP_OTP_RESEND_LIMIT,
          retryAfterSeconds,
          otpValiditySeconds: Math.floor(SIGNUP_OTP_VALIDITY_MS / 1000),
          resendCooldownSeconds: Math.floor(SIGNUP_OTP_COOLDOWN_MS / 1000),
        });
      }
    }

    const otp = isTestNumber
      ? "123456"
      : crypto.randomInt(100000, 999999).toString();
    const expiresAt = new Date(
      Date.now() + (isTestNumber ? 365 * 24 * 60 * 60 * 1000 : (isSignupPurpose ? SIGNUP_OTP_VALIDITY_MS : 5 * 60 * 1000)),
    );
    const nextSendCount = sendCountToday + 1;
    const nextResendCount = Math.max(0, nextSendCount - 1);
    const nextResendRemaining = Math.max(0, SIGNUP_OTP_RESEND_LIMIT - nextResendCount);

    const persistSignupQuotaState = async () => {
      await SignupOtpQuota.findOneAndUpdate(
        { phone: normalizedPhone },
        {
          phone: normalizedPhone,
          quotaDate: todayIstDateKey,
          sendCount: nextSendCount,
          lastSentAt: now,
        },
        { upsert: true, new: true },
      );
    };

    await Otp.findOneAndUpdate(
      { phone: normalizedPhone },
      { otp, expiresAt },
      { upsert: true, new: true },
    );

    // Send SMS via Twilio (skip for test number)
    const smsResult = isTestNumber ? { success: true } : await sendOtpSms(normalizedPhone, otp);
    if (!smsResult.success) {
      const smsError = String(smsResult.error || "");
      console.error("[OTP] send-otp delivery failed", {
        phone: normalizedPhone,
        error: smsError,
      });
      if (isNonProduction()) {
        await persistSignupQuotaState();
        return res.json({
          message: "OTP generated for development. SMS delivery failed.",
          ...(isSignupPurpose
            ? {
                resendCount: nextResendCount,
                resendRemaining: nextResendRemaining,
                maxResends: SIGNUP_OTP_RESEND_LIMIT,
                otpValiditySeconds: Math.floor(SIGNUP_OTP_VALIDITY_MS / 1000),
                resendCooldownSeconds: Math.floor(
                  SIGNUP_OTP_COOLDOWN_MS / 1000,
                ),
              }
            : {}),
          devOtp: otp,
          warning: smsError || "SMS delivery failed",
        });
      }
      await Otp.deleteOne({ phone: normalizedPhone });
      if (isSmsConfigError(smsError)) {
        return res.status(503).json({
          message: "OTP service is not configured. Please contact support.",
        });
      }
      return res
        .status(503)
        .json({ message: "Failed to send OTP. Please try again." });
    }

    await persistSignupQuotaState();

    res.json({
      message:
        nextResendCount > 0
          ? `OTP sent. ${nextResendRemaining} attempt${nextResendRemaining === 1 ? "" : "s"} remaining for today.`
          : `OTP sent. ${nextResendRemaining} attempts remaining for today.`,
      resendCount: nextResendCount,
      resendRemaining: nextResendRemaining,
      maxResends: SIGNUP_OTP_RESEND_LIMIT,
      otpValiditySeconds: Math.floor(SIGNUP_OTP_VALIDITY_MS / 1000),
      resendCooldownSeconds: Math.floor(SIGNUP_OTP_COOLDOWN_MS / 1000),
      ...(isNonProduction() && { devOtp: otp }),
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// ----------------------
// 2. VERIFY OTP (phone + otp) -> login if exists, else needsRegistration
// ----------------------
router.post("/verify-otp", async (req, res) => {
  try {
    const { phone, otp } = req.body;
    if (!phone || !otp)
      return res
        .status(400)
        .json({ message: "Phone number and OTP are required" });

    const normalizedPhone = String(phone).trim();
    const normalizedOtp = String(otp).trim();
    let verifiedMessage = "OTP verified successfully";

    const isTestNumber = normalizedPhone === "9999999999" || normalizedPhone === "+919999999999";
    const isTestOtp = normalizedOtp === "123456";

    let otpDoc = null;
    if (isTestNumber && isTestOtp) {
      // Static bypass for Play Store testing
    } else {
      otpDoc = await Otp.findOne({
        phone: normalizedPhone,
        otp: normalizedOtp,
      });

      if (!otpDoc)
        return res.status(401).json({ message: "Invalid or expired OTP" });
      if (new Date() > otpDoc.expiresAt)
        return res.status(401).json({ message: "OTP has expired" });

      await Otp.deleteOne({ _id: otpDoc._id });
    }

    const user = await User.findOne({ phone: normalizedPhone });
    if (user) {
      if (user.isBlocked) {
        const reason = String(user.blockReason || "").trim();
        return res.status(403).json({
          message: reason
            ? `Your account is blocked. Reason: ${reason}. Please contact support.`
            : "Your account is blocked. Please contact support.",
        });
      }
      // Allow all roles to login to the MR app as requested
      /*
      const isMrApp = String(req.headers["x-app"] || "").toLowerCase() === "mr";
      if (isMrApp && user.role !== "agent") {
        return res.status(403).json({
          message:
            "This app is for agents only. Your number is registered as a customer.",
          code: "NOT_AGENT",
        });
      }
      */

      // Generate token
      const token = generateToken({ id: user._id });

      // Create session record
      try {
        await createSession(user._id, token, 604800, req); // 7 days expiry
      } catch (sessionError) {
        console.error("Session creation failed:", sessionError);
        // Don't fail login if session creation fails
      }

      const userObj = user.toObject();
      delete userObj.password;
      return res.json({
        message: verifiedMessage,
        user: userObj,
        token,
      });
    }

    // First-time user: return tempToken for complete-registration
    const tempToken = generateToken(
      { phone: normalizedPhone, verified: true },
      "10m",
    );
    res.json({
      message: verifiedMessage,
      needsRegistration: true,
      phone: normalizedPhone,
      tempToken,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// ----------------------
// 3. COMPLETE REGISTRATION (first-time user: name, email, referralCode)
// Retailer app (no x-app): role "user", referredBy from agent's referralCode.
// MR app (x-app: mr): role "agent", create Agent, referralCode from Agent.
// ----------------------
router.post("/complete-registration", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer "))
      return res.status(401).json({ message: "Temp token required" });

    let decoded;
    try {
      decoded = jwt.verify(authHeader.split(" ")[1], process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ message: "Invalid or expired token" });
    }
    if (!decoded.verified || !decoded.phone)
      return res.status(401).json({ message: "Invalid token" });

    const { name, email, password, referralCode } = req.body;
    if (!name || !email)
      return res.status(400).json({ message: "Name and email are required" });

    const normalizedEmail = normalizeEmail(email);
    const existingEmail = await User.findOne({ email: normalizedEmail });
    if (existingEmail)
      return res.status(400).json({ message: "Email already registered" });

    const existingPhone = await User.findOne({ phone: decoded.phone });
    if (existingPhone)
      return res.status(400).json({ message: "Phone already registered" });

    // Resolve referrer by referral code: check User first, then Agent (so both agent MRxxx and retailer REFxxx codes work)
    let referredBy = null;
    const code = referralCode != null ? String(referralCode).trim() : "";
    if (code) {
      const codeUpper = code.toUpperCase();
      let referrerUser = await User.findOne({ referralCode: codeUpper });
      if (referrerUser) {
        referredBy = referrerUser._id;
      } else {
        const referrerAgent = await Agent.findOne({ referralCode: codeUpper });
        if (referrerAgent && referrerAgent.user) {
          referredBy = referrerAgent.user;
          // Sync Agent's code to User so future lookups work
          await User.findByIdAndUpdate(referrerAgent.user, {
            referralCode: codeUpper,
          });
        }
      }
    }

    const isMrApp = String(req.headers["x-app"] || "").toLowerCase() === "mr";
    const trimmedPassword = password != null ? String(password).trim() : "";
    if (trimmedPassword && trimmedPassword.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }
    const passwordToStore =
      trimmedPassword || crypto.randomBytes(32).toString("hex");
    const hashedPassword = await bcrypt.hash(passwordToStore, 10);

    if (isMrApp) {
      // MR app: create agent + Agent
      const newUser = await User.create({
        name: String(name).trim(),
        email: normalizedEmail,
        phone: decoded.phone,
        password: hashedPassword,
        referredBy,
        role: "agent",
      });

      let referredByAgent = null;
      if (referredBy) {
        const refAgent = await Agent.findOne({ user: referredBy });
        if (refAgent) referredByAgent = refAgent._id;
      }

      const agent = await Agent.create({
        user: newUser._id,
        name: String(name).trim(),
        email: normalizedEmail,
        phone: decoded.phone,
        referredBy: referredByAgent,
      });
      newUser.referralCode = agent.referralCode;
      await newUser.save();

      const token = generateToken({ id: newUser._id });
      try {
        await createSession(newUser._id, token, 604800, req);
      } catch (sessionError) {
        console.error("Session creation failed:", sessionError);
      }

      return res.status(201).json({
        message: "Registration complete",
        user: stripPassword(newUser),
        token,
      });
    }

    // Retailer app: create user only, set referredBy from referral code
    const newUser = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      phone: decoded.phone,
      password: hashedPassword,
      referredBy,
      role: "user",
    });

    const token = generateToken({ id: newUser._id });
    try {
      await createSession(newUser._id, token, 604800, req);
    } catch (sessionError) {
      console.error("Session creation failed:", sessionError);
    }

    res.status(201).json({
      message: "Registration complete",
      user: stripPassword(newUser),
      token,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// ----------------------
// PASSWORD RESET FLOW (phone OTP -> new password)
// ----------------------
router.post("/password-reset/send-otp", async (req, res) => {
  try {
    const phone = normalizePhone(req.body?.phone);
    if (!phone)
      return res.status(400).json({ message: "Phone number is required" });

    const user = await User.findOne({ phone });
    if (!user)
      return res
        .status(404)
        .json({ message: "No account found for this phone number" });

    const normalizedPhone = phone;
    const now = new Date();
    const todayIstDateKey = getIstDateKey(now);
    
    const quotaDoc = await SignupOtpQuota.findOne({ phone: normalizedPhone })
      .select("quotaDate sendCount lastSentAt")
      .lean();
    const isSameIstDay = quotaDoc?.quotaDate === todayIstDateKey;
    const sendCountToday = isSameIstDay ? Number(quotaDoc?.sendCount || 0) : 0;

    const isTestNumber =
      normalizedPhone === "9999999999" || normalizedPhone === "+919999999999";

    if (!isTestNumber && sendCountToday >= SIGNUP_OTP_MAX_SENDS_PER_DAY) {
      const nextResetAt = getNextIstMidnight(now);
      const nextResetAtIst = formatIstDateTime(nextResetAt);
      return res.status(429).json({
        message: `OTP limit reached (5 per day). Try again after ${nextResetAtIst}.`,
        resendCount: sendCountToday,
        resendRemaining: 0,
      });
    }

    if (!isTestNumber && sendCountToday > 0 && quotaDoc?.lastSentAt) {
      const cooldownLeftMs = SIGNUP_OTP_COOLDOWN_MS - (Date.now() - new Date(quotaDoc.lastSentAt).getTime());
      if (cooldownLeftMs > 0) {
        const retryAfterSeconds = Math.ceil(cooldownLeftMs / 1000);
        return res.status(429).json({
          message: `Please wait ${retryAfterSeconds}s before requesting again.`,
        });
      }
    }

    const otp = crypto.randomInt(100000, 999999).toString();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    const nextSendCount = sendCountToday + 1;
    const nextResendCount = Math.max(0, nextSendCount - 1);
    const nextResendRemaining = Math.max(0, SIGNUP_OTP_RESEND_LIMIT - nextResendCount);

    const persistQuotaState = async () => {
      await SignupOtpQuota.findOneAndUpdate(
        { phone: normalizedPhone },
        {
          phone: normalizedPhone,
          quotaDate: todayIstDateKey,
          sendCount: nextSendCount,
          lastSentAt: now,
        },
        { upsert: true, new: true },
      );
    };

    await Otp.findOneAndUpdate(
      { phone },
      { otp, expiresAt },
      { upsert: true, new: true },
    );

    const smsResult = await sendOtpSms(phone, otp);
    if (!smsResult.success) {
      const smsError = String(smsResult.error || "");
      console.error("[OTP] password-reset send-otp delivery failed", {
        phone,
        error: smsError,
      });
      if (isNonProduction()) {
        await persistQuotaState();
        return res.json({
          message: "OTP generated for development. SMS delivery failed.",
          devOtp: otp,
          warning: smsError || "SMS delivery failed",
        });
      }
      await Otp.deleteOne({ phone });
      if (isSmsConfigError(smsError)) {
        return res.status(503).json({
          message: "OTP service is not configured. Please contact support.",
        });
      }
      return res
        .status(503)
        .json({ message: "Failed to send OTP. Please try again." });
    }

    await persistQuotaState();

    res.json({
      message: nextResendCount > 0 
        ? `OTP sent. ${nextResendRemaining} attempt${nextResendRemaining === 1 ? "" : "s"} remaining for today.`
        : `OTP sent successfully. ${nextResendRemaining} attempts remaining for today.`,
      resendCount: nextResendCount,
      resendRemaining: nextResendRemaining,
      ...(isNonProduction() && { devOtp: otp }),
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/password-reset/verify-otp", async (req, res) => {
  try {
    const phone = normalizePhone(req.body?.phone);
    const otp = String(req.body?.otp || "").trim();
    if (!phone || !otp) {
      return res
        .status(400)
        .json({ message: "Phone number and OTP are required" });
    }

    const otpDoc = await Otp.findOne({ phone, otp });
    if (!otpDoc)
      return res.status(401).json({ message: "Invalid or expired OTP" });
    if (new Date() > otpDoc.expiresAt)
      return res.status(401).json({ message: "OTP has expired" });

    const user = await User.findOne({ phone });
    if (!user)
      return res
        .status(404)
        .json({ message: "No account found for this phone number" });

    await Otp.deleteOne({ _id: otpDoc._id });

    const tempToken = generateToken(
      { phone, userId: user._id, passwordReset: true },
      "10m",
    );
    res.json({
      message: "OTP verified",
      tempToken,
      user: {
        name: user.name || "",
        email: user.email || "",
        phone: user.phone || phone,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/password-reset/complete", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Temp token required" });
    }

    let decoded;
    try {
      decoded = jwt.verify(authHeader.split(" ")[1], process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ message: "Invalid or expired token" });
    }

    if (!decoded.passwordReset || !decoded.phone || !decoded.userId) {
      return res.status(401).json({ message: "Invalid token" });
    }

    const { password, email } = req.body;
    const trimmedPassword = String(password || "").trim();
    if (trimmedPassword.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }

    const normalizedEmail =
      email != null && String(email).trim() !== "" ? normalizeEmail(email) : "";

    const user = await User.findById(decoded.userId);
    if (!user || normalizePhone(user.phone) !== normalizePhone(decoded.phone)) {
      return res.status(404).json({ message: "User not found" });
    }

    if (normalizedEmail) {
      const existingEmail = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: user._id },
      });
      if (existingEmail) {
        return res.status(400).json({ message: "Email already registered" });
      }
      user.email = normalizedEmail;
    }

    user.password = await bcrypt.hash(trimmedPassword, 10);
    user.passwordChangedAt = new Date();
    await user.save();

    res.json({
      message: "Password updated successfully",
      user: stripPassword(user),
      token: generateToken({ id: user._id }),
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// ----------------------
// SIGNUP (email + password, optional referralCode)
// ----------------------
router.post("/signup", async (req, res) => {
  try {
    const { name, email, password, phone, referralCode } = req.body;

    if (!name || !email || !password || !phone)
      return res.status(400).json({ message: "All fields are required" });

    const normalizedEmail = normalizeEmail(email);
    const normalizedPhone = normalizePhone(phone);

    const existingUser = await User.findOne({
      $or: [{ email: normalizedEmail }, { phone: normalizedPhone }],
    });
    if (existingUser) {
      if (existingUser.email === normalizedEmail)
        return res.status(400).json({ message: "Email already exists" });
      return res.status(400).json({ message: "Phone already exists" });
    }

    let referredBy = null;
    if (referralCode && String(referralCode).trim()) {
      const referrer = await User.findOne({
        referralCode: String(referralCode).trim().toUpperCase(),
      });
      if (referrer) referredBy = referrer._id;
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = await User.create({
      name,
      email: normalizedEmail,
      password: hashedPassword,
      phone: normalizedPhone,
      referredBy,
    });

    const userObj = newUser.toObject();
    delete userObj.password;

    res.status(201).json({
      message: "Signup successful",
      user: userObj,
      token: generateToken({ id: newUser._id }),
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// ----------------------
// LOGIN (email + password)
// ----------------------
router.post("/login", async (req, res) => {
  try {
    const { email, phone, password } = req.body;
    let user;

    if (email) {
      const normalizedEmail = normalizeEmail(email);
      user = await User.findOne({ email: normalizedEmail });
    } else if (phone) {
      const normalizedPhone = normalizePhone(phone);
      user = await User.findOne({ phone: normalizedPhone });
    }

    if (!user)
      return res.status(401).json({ message: "Invalid email/phone or password" });
    if (!user.password)
      return res.status(401).json({
        message: "This account uses OTP login. Use phone + OTP.",
      });
    if (user.isBlocked)
      return res.status(403).json({
        message: user.blockReason
          ? `Your account is blocked. Reason: ${user.blockReason}. Please contact support.`
          : "Your account is blocked. Please contact support.",
      });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch)
      return res.status(401).json({ message: "Invalid email or password" });

    // Generate JWT token
    const token = generateToken({ id: user._id });

    // Create session record (mandatory to avoid instant logout on protected APIs)
    await createSession(user._id, token, 604800, req); // 7 days expiry

    res.json({
      message: "Login successful",
      user: stripPassword(user),
      token,
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

router.post("/admin/forgot-password/questions", async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!email)
      return res.status(400).json({ message: "Admin email is required" });

    const user = await User.findOne({ email, role: "admin" }).select(
      "adminSecurityQuestions",
    );
    if (!user) {
      return res.status(404).json({ message: "Admin account not found" });
    }

    const questions = Array.isArray(user.adminSecurityQuestions)
      ? user.adminSecurityQuestions
          .map((item) => String(item?.question || "").trim())
          .filter(Boolean)
      : [];

    if (questions.length !== 3) {
      return res.status(400).json({
        message: "Security questions are not configured for this admin",
      });
    }

    res.json({ questions });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

router.post(
  "/admin/forgot-password/verify-security-answers",
  async (req, res) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const securityQuestions = Array.isArray(req.body?.securityQuestions)
        ? req.body.securityQuestions
        : [];

      if (!email)
        return res.status(400).json({ message: "Admin email is required" });
      if (securityQuestions.length !== 3) {
        return res
          .status(400)
          .json({ message: "Please answer all 3 security questions" });
      }

      const user = await User.findOne({ email, role: "admin" }).select(
        "adminSecurityQuestions.question adminSecurityQuestions.updatedAt +adminSecurityQuestions.answerHash",
      );
      if (!user) {
        return res.status(404).json({ message: "Admin account not found" });
      }

      const savedQuestions = Array.isArray(user.adminSecurityQuestions)
        ? user.adminSecurityQuestions
        : [];
      if (savedQuestions.length !== 3) {
        return res.status(400).json({
          message: "Security questions are not configured for this admin",
        });
      }

      const hasInvalidConfiguredQuestion = savedQuestions.some((item) => {
        const question = String(item?.question || "").trim();
        const answerHash = String(item?.answerHash || "").trim();
        return !question || !answerHash;
      });
      if (hasInvalidConfiguredQuestion) {
        return res.status(400).json({
          message:
            "Security questions are not configured correctly. Please update them from Admin Security.",
        });
      }

      const savedQuestionMap = new Map(
        savedQuestions.map((item) => [
          String(item?.question || "")
            .trim()
            .toLowerCase(),
          item,
        ]),
      );

      const seenQuestions = new Set();
      for (const item of securityQuestions) {
        const question = String(item?.question || "").trim();
        const answer = String(item?.answer || "").trim();

        if (!question || !answer) {
          return res
            .status(400)
            .json({ message: "Each security question must have an answer" });
        }

        const key = question.toLowerCase();
        if (seenQuestions.has(key)) {
          return res
            .status(400)
            .json({ message: "Security questions must be unique" });
        }
        seenQuestions.add(key);

        const matchedQuestion = savedQuestionMap.get(key);
        if (!matchedQuestion) {
          return res
            .status(401)
            .json({ message: "Security question verification failed" });
        }

        const storedHash = String(matchedQuestion?.answerHash || "").trim();
        if (!storedHash) {
          return res.status(400).json({
            message:
              "Security questions are not configured correctly. Please update them from Admin Security.",
          });
        }

        let isAnswerValid = false;
        try {
          isAnswerValid = await bcrypt.compare(answer, storedHash);
        } catch {
          return res.status(400).json({
            message:
              "Security questions are not configured correctly. Please update them from Admin Security.",
          });
        }
        if (!isAnswerValid) {
          return res
            .status(401)
            .json({ message: "Security question verification failed" });
        }
      }

      const resetToken = generateToken(
        { id: user._id, purpose: "admin-forgot-password-reset" },
        "10m",
      );
      res.json({
        message: "Security questions verified",
        resetToken,
      });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

router.post("/admin/forgot-password/reset", async (req, res) => {
  try {
    const resetToken = String(req.body?.resetToken || "").trim();
    const newPassword = String(req.body?.newPassword || "").trim();
    const confirmPassword = String(req.body?.confirmPassword || "").trim();

    if (!resetToken)
      return res.status(400).json({ message: "Reset token is required" });
    if (!newPassword || !confirmPassword) {
      return res
        .status(400)
        .json({ message: "New password and confirm password are required" });
    }
    if (newPassword.length < 6) {
      return res
        .status(400)
        .json({ message: "New password must be at least 6 characters" });
    }
    if (newPassword !== confirmPassword) {
      return res
        .status(400)
        .json({ message: "New password and confirm password do not match" });
    }

    let decoded;
    try {
      decoded = jwt.verify(resetToken, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({
        message: "Reset session expired. Verify security questions again.",
      });
    }

    if (!decoded?.id || decoded?.purpose !== "admin-forgot-password-reset") {
      return res.status(401).json({ message: "Invalid reset token" });
    }

    const user = await User.findOne({ _id: decoded.id, role: "admin" });
    if (!user) {
      return res.status(404).json({ message: "Admin account not found" });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.passwordChangedAt = new Date();
    await user.save();

    await Session.updateMany(
      { user: user._id, isRevoked: false },
      {
        $set: {
          isRevoked: true,
          revokedAt: new Date(),
          revokedBy: user._id,
          revokeReason: "admin_password_reset",
        },
      },
    );

    res.json({
      message:
        "Password reset successful. Please login with your new password.",
    });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// ----------------------
// Admin: change own password
// ----------------------
router.put(
  "/admin/password",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const currentPassword = String(req.body?.currentPassword || "").trim();
      const newPassword = String(req.body?.newPassword || "").trim();
      const confirmPassword = String(req.body?.confirmPassword || "").trim();

      if (!currentPassword || !newPassword || !confirmPassword) {
        return res.status(400).json({
          message:
            "Current password, new password, and confirm password are required",
        });
      }
      if (newPassword.length < 6) {
        return res
          .status(400)
          .json({ message: "New password must be at least 6 characters" });
      }
      if (newPassword !== confirmPassword) {
        return res
          .status(400)
          .json({ message: "New password and confirm password do not match" });
      }

      const user = await User.findById(req.user._id);
      if (!user) return res.status(404).json({ message: "User not found" });
      if (!user.password) {
        return res.status(400).json({
          message: "This account uses OTP login and has no password set",
        });
      }

      const isMatch = await bcrypt.compare(currentPassword, user.password);
      if (!isMatch) {
        return res
          .status(401)
          .json({ message: "Current password is incorrect" });
      }

      user.password = await bcrypt.hash(newPassword, 10);
      user.passwordChangedAt = new Date();
      await user.save();

      await Session.updateMany(
        { user: user._id, isRevoked: false },
        {
          $set: {
            isRevoked: true,
            revokedAt: new Date(),
            revokedBy: user._id,
            revokeReason: "admin_password_change",
          },
        },
      );

      res.json({ message: "Password updated successfully" });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

router.post(
  "/admin/security/verify-password",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const password = String(req.body?.password || "").trim();
      if (!password)
        return res.status(400).json({ message: "Password is required" });

      const user = await User.findById(req.user._id);
      if (!user) return res.status(404).json({ message: "User not found" });
      if (!user.password) {
        return res
          .status(400)
          .json({ message: "This account does not have a password set" });
      }

      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch)
        return res.status(401).json({ message: "Invalid password" });

      const canAccessPrimaryAdmin = await hasPrimaryAdminAccess(user);
      if (canAccessPrimaryAdmin && !user.isPrimaryAdmin) {
        user.isPrimaryAdmin = true;
        await user.save();
      }

      res.json({
        message: "Access verified",
        isPrimaryAdmin: canAccessPrimaryAdmin,
        primaryAdminEmail: await getPrimaryAdminEmail(),
      });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

router.get(
  "/admin/security-questions",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const user = await User.findById(req.user._id).select(
        "adminSecurityQuestions",
      );
      if (!user) return res.status(404).json({ message: "User not found" });

      const questions = Array.isArray(user.adminSecurityQuestions)
        ? user.adminSecurityQuestions
            .map((item) => String(item?.question || "").trim())
            .filter(Boolean)
        : [];

      res.json({
        questions,
        total: questions.length,
        configured: questions.length === 3,
        options: ADMIN_SECURITY_QUESTION_OPTIONS,
      });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

router.put(
  "/admin/security-questions",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const securityQuestions = Array.isArray(req.body?.securityQuestions)
        ? req.body.securityQuestions
        : [];

      if (securityQuestions.length !== 3) {
        return res
          .status(400)
          .json({ message: "Exactly 3 security questions are required" });
      }

      const seenQuestions = new Set();
      const normalizedItems = [];

      for (const item of securityQuestions) {
        const question = String(item?.question || "").trim();
        const answer = String(item?.answer || "").trim();

        if (!question || !answer) {
          return res.status(400).json({
            message: "Each security question must have a question and answer",
          });
        }
        if (!ADMIN_SECURITY_QUESTION_OPTIONS.includes(question)) {
          return res
            .status(400)
            .json({ message: "Invalid security question selected" });
        }
        const questionKey = question.toLowerCase();
        if (seenQuestions.has(questionKey)) {
          return res
            .status(400)
            .json({ message: "Security questions must be unique" });
        }
        if (answer.length < 2 || answer.length > 200) {
          return res.status(400).json({
            message: "Each answer must be between 2 and 200 characters",
          });
        }

        seenQuestions.add(questionKey);
        normalizedItems.push({
          question,
          answerHash: await bcrypt.hash(answer, 10),
          updatedAt: new Date(),
        });
      }

      const user = await User.findById(req.user._id);
      if (!user) return res.status(404).json({ message: "User not found" });

      user.adminSecurityQuestions = normalizedItems;
      await user.save();

      res.json({
        message: "Security questions updated successfully",
        questions: normalizedItems.map((item) => item.question),
      });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

router.post(
  "/admin/email-change/request-old",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      if (!(await hasPrimaryAdminAccess(req.user))) {
        return res
          .status(403)
          .json({ message: "Only primary admin can change the primary email" });
      }

      const currentEmail = normalizeEmail(
        req.body?.currentEmail || req.user?.email,
      );
      const newEmail = normalizeEmail(req.body?.newEmail);
      if (!currentEmail || !newEmail) {
        return res
          .status(400)
          .json({ message: "Current email and new email are required" });
      }

      const user = await User.findById(req.user._id);
      if (!user) return res.status(404).json({ message: "User not found" });
      if (normalizeEmail(user.email) !== currentEmail) {
        return res
          .status(400)
          .json({ message: "Current email does not match your account" });
      }

      const existing = await User.findOne({
        email: newEmail,
        _id: { $ne: user._id },
      });
      if (existing)
        return res.status(400).json({ message: "New email already exists" });

      const otp = await createAdminOtp({
        email: currentEmail,
        destination: currentEmail,
        purpose: "admin-email-change-old",
        meta: { newEmail },
      });

      const sendResult = await sendAdminEmailOtp({
        to: currentEmail,
        otp,
        subject: "Verify your admin email change",
        messagePrefix: "Your verification code for admin email change is",
      });

      if (sendResult?.success === false) {
        return res.json({
          message: `OTP generated locally because email delivery failed: ${sendResult.error || "Mail provider rejected the request"}`,
          mailStatusCode: sendResult.statusCode || null,
        });
      }

      res.json({ message: "OTP sent to current email" });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

router.post(
  "/admin/email-change/verify-old",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      if (!(await hasPrimaryAdminAccess(req.user))) {
        return res
          .status(403)
          .json({ message: "Only primary admin can change the primary email" });
      }

      const currentEmail = normalizeEmail(
        req.body?.currentEmail || req.user?.email,
      );
      const newEmail = normalizeEmail(req.body?.newEmail);
      const otp = String(req.body?.otp || "").trim();
      if (!currentEmail || !newEmail || !otp) {
        return res
          .status(400)
          .json({ message: "Current email, new email, and OTP are required" });
      }

      const verification = await verifyAdminOtp({
        email: currentEmail,
        destination: currentEmail,
        purpose: "admin-email-change-old",
        otp,
      });
      if (!verification.ok)
        return res.status(401).json({ message: verification.message });

      const pendingNewEmail = normalizeEmail(
        verification.otpDoc.meta?.newEmail,
      );
      if (pendingNewEmail !== newEmail) {
        return res
          .status(400)
          .json({ message: "New email does not match the pending request" });
      }

      const newOtp = await createAdminOtp({
        email: currentEmail,
        destination: newEmail,
        purpose: "admin-email-change-new",
        meta: { currentEmail },
      });

      const sendResult = await sendAdminEmailOtp({
        to: newEmail,
        otp: newOtp,
        subject: "Verify your new admin email",
        messagePrefix: "Your verification code for the new admin email is",
      });

      if (sendResult?.success === false) {
        return res.json({
          message: `Old email verified. New email OTP generated locally because email delivery failed: ${sendResult.error || "Mail provider rejected the request"}`,
          mailStatusCode: sendResult.statusCode || null,
        });
      }

      res.json({ message: "Old email verified. OTP sent to new email." });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

router.post(
  "/admin/email-change/verify-new",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      if (!(await hasPrimaryAdminAccess(req.user))) {
        return res
          .status(403)
          .json({ message: "Only primary admin can change the primary email" });
      }

      const currentEmail = normalizeEmail(
        req.body?.currentEmail || req.user?.email,
      );
      const newEmail = normalizeEmail(req.body?.newEmail);
      const otp = String(req.body?.otp || "").trim();
      if (!currentEmail || !newEmail || !otp) {
        return res
          .status(400)
          .json({ message: "Current email, new email, and OTP are required" });
      }

      const verification = await verifyAdminOtp({
        email: currentEmail,
        destination: newEmail,
        purpose: "admin-email-change-new",
        otp,
      });
      if (!verification.ok)
        return res.status(401).json({ message: verification.message });

      if (
        normalizeEmail(verification.otpDoc.meta?.currentEmail) !== currentEmail
      ) {
        return res
          .status(400)
          .json({ message: "Email change request expired or mismatched" });
      }

      const user = await User.findById(req.user._id);
      if (!user) return res.status(404).json({ message: "User not found" });

      const existing = await User.findOne({
        email: newEmail,
        _id: { $ne: user._id },
      });
      if (existing)
        return res.status(400).json({ message: "New email already exists" });

      user.email = newEmail;
      user.isPrimaryAdmin = true;
      await user.save();

      await AdminOtp.deleteMany({
        $or: [
          { email: currentEmail, purpose: "admin-email-change-old" },
          { email: currentEmail, purpose: "admin-email-change-new" },
        ],
      });

      res.json({ message: "Email changed successfully", email: user.email });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

// ----------------------
// Admin: add/list/remove admins
// ----------------------
router.get(
  "/admin/users",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const primaryAdmin = await ensurePrimaryAdminUser();
      const admins = await User.find({
        $or: [
          { role: "admin" },
          { isPrimaryAdmin: true },
          { email: PRIMARY_ADMIN_EMAIL },
        ],
      })
        .select("-password")
        .sort({ createdAt: -1 });
      const primaryAdminId = String(primaryAdmin?._id || "");
      const seenKeys = new Set();
      const normalizedAdmins = admins.filter((admin) => {
        const key = String(admin?._id || admin?.email || "")
          .trim()
          .toLowerCase();
        if (!key || seenKeys.has(key)) return false;
        seenKeys.add(key);
        return true;
      });

      res.json({
        total: normalizedAdmins.length,
        admins: normalizedAdmins.map((admin) => ({
          ...admin.toObject(),
          isPrimaryAdmin:
            Boolean(admin?.isPrimaryAdmin) ||
            String(admin?._id || "") === primaryAdminId,
        })),
        primaryAdminEmail: normalizeEmail(
          primaryAdmin?.email || PRIMARY_ADMIN_EMAIL,
        ),
      });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

router.post(
  "/admin/users",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      if (!(await hasPrimaryAdminAccess(req.user))) {
        return res
          .status(403)
          .json({ message: "Only primary admin can add new admin users" });
      }

      const name = String(req.body?.name || "").trim();
      const email = normalizeEmail(req.body?.email);
      const phone = normalizePhone(req.body?.phone);
      const password = String(req.body?.password || "").trim();

      if (!name || !email || !phone || !password) {
        return res
          .status(400)
          .json({ message: "Name, email, phone, and password are required" });
      }
      if (password.length < 6) {
        return res
          .status(400)
          .json({ message: "Password must be at least 6 characters" });
      }

      const existingEmail = await User.findOne({ email });
      if (existingEmail)
        return res.status(400).json({ message: "Email already exists" });

      const existingPhone = await User.findOne({ phone });
      if (existingPhone)
        return res.status(400).json({ message: "Phone already exists" });

      const hashedPassword = await bcrypt.hash(password, 10);
      const admin = await User.create({
        name,
        email,
        phone,
        password: hashedPassword,
        role: "admin",
        isVerified: true,
      });

      res.status(201).json({
        message: "Admin created successfully",
        admin: stripPassword(admin),
      });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

router.delete(
  "/admin/users/:userId",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      if (!(await hasPrimaryAdminAccess(req.user))) {
        return res
          .status(403)
          .json({ message: "Only primary admin can remove admin users" });
      }

      const { userId } = req.params;
      if (String(req.user?._id) === String(userId)) {
        return res
          .status(400)
          .json({ message: "You cannot remove your own admin account" });
      }

      const admin = await User.findById(userId);
      if (!admin) return res.status(404).json({ message: "Admin not found" });
      if (admin.role !== "admin") {
        return res
          .status(400)
          .json({ message: "Selected user is not an admin" });
      }
      if (isPrimaryAdminUser(admin)) {
        return res
          .status(400)
          .json({ message: "Primary admin account cannot be removed" });
      }

      await User.deleteOne({ _id: admin._id });
      res.json({ message: "Admin removed successfully" });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

// ----------------------
// KYC Submission (protected, upload docs)
// ----------------------
router.put(
  "/kyc",
  protect,
  upload.fields([
    { name: "aadharDoc", maxCount: 1 },
    { name: "aadharBackDoc", maxCount: 1 },
    { name: "drugLicenseDoc", maxCount: 1 },
    { name: "gstDoc", maxCount: 1 },
    { name: "panDoc", maxCount: 1 },
    { name: "shopImage", maxCount: 1 },
    { name: "cancelChequeDoc", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const user = await User.findById(req.user._id);
      if (!user) return res.status(404).json({ message: "User not found" });
      const isAgentUser = String(user.role || "").toLowerCase() === "agent";

      const {
        aadharNumber,
        drugLicenseNumber,
        gstNumber,
        panNumber,
        bankName,
        accountHolderName,
        accountNumber,
        ifscCode,
      } = req.body;

      const normalizedDrugLicenseNumber = String(
        drugLicenseNumber || "",
      ).trim();
      const normalizedGstNumber = String(gstNumber || "")
        .trim()
        .toUpperCase();
      const normalizedBankName = String(bankName || "").trim();
      const normalizedAccountHolderName = String(
        accountHolderName || "",
      ).trim();
      const normalizedAccountNumber = String(accountNumber || "").trim();
      const normalizedIfscCode = String(ifscCode || "")
        .trim()
        .toUpperCase();
      const files = req.files;

      const effectiveAadharDoc = files?.aadharDoc?.[0] || user.aadharDoc;
      const effectiveAadharBackDoc = files?.aadharBackDoc?.[0] || user.aadharBackDoc;
      const effectiveDrugLicenseDoc = files?.drugLicenseDoc?.[0] || user.drugLicenseDoc;
      const effectiveCancelChequeDoc = files?.cancelChequeDoc?.[0] || user.cancelChequeDoc;
      const effectiveGstDoc = files?.gstDoc?.[0] || user.gstDoc;
      const effectiveShopImage = files?.shopImage?.[0] || user.shopImage;
      const effectivePanDoc = files?.panDoc?.[0] || user.panDoc;

      const effectiveGstNumber = normalizedGstNumber || String(user.gstNumber || "").trim().toUpperCase();

      // Unified KYC: All fields are mandatory
      if (!aadharNumber && !user.aadharNumber) return res.status(400).json({ message: "Aadhar number is required" });
      if (!effectiveAadharDoc) return res.status(400).json({ message: "Aadhar front photo is required" });
      if (!effectiveAadharBackDoc) return res.status(400).json({ message: "Aadhar back photo is required" });

      if (!panNumber && !user.panNumber) return res.status(400).json({ message: "PAN number is required" });
      if (!effectivePanDoc) return res.status(400).json({ message: "PAN card photo is required" });

      if (!normalizedDrugLicenseNumber && !String(user.drugLicenseNumber || "").trim()) {
        return res.status(400).json({ message: "Drug license number is required" });
      }
      if (!effectiveDrugLicenseDoc) return res.status(400).json({ message: "Drug license document is required" });

      if (!effectiveGstNumber) return res.status(400).json({ message: "GST number is required" });
      if (effectiveGstNumber && !GST_REGEX.test(effectiveGstNumber)) {
        return res.status(400).json({ message: "Invalid GST number. Enter a valid 15-character GSTIN" });
      }
      if (!effectiveGstDoc) return res.status(400).json({ message: "GST certificate photo is required" });

      if (!effectiveShopImage) return res.status(400).json({ message: "Shop photo is required" });

      if (!normalizedBankName && !String(user.bankName || "").trim()) return res.status(400).json({ message: "Bank name is required" });
      if (!normalizedAccountHolderName && !String(user.accountHolderName || "").trim()) return res.status(400).json({ message: "Account holder name is required" });
      if (!normalizedAccountNumber && !String(user.accountNumber || "").trim()) return res.status(400).json({ message: "Account number is required" });
      if (normalizedAccountNumber && !ACCOUNT_NUMBER_REGEX.test(normalizedAccountNumber)) {
        return res.status(400).json({ message: "Account number must be 9-18 digits" });
      }
      if (!normalizedIfscCode && !String(user.ifscCode || "").trim()) return res.status(400).json({ message: "IFSC code is required" });
      if (normalizedIfscCode && !IFSC_REGEX.test(normalizedIfscCode)) {
        return res.status(400).json({ message: "Invalid IFSC code. Example: SBIN0001234" });
      }
      if (!effectiveCancelChequeDoc) return res.status(400).json({ message: "Cancel cheque photo is required" });

      if (aadharNumber) user.aadharNumber = aadharNumber;
      if (!isAgentUser && normalizedDrugLicenseNumber)
        user.drugLicenseNumber = normalizedDrugLicenseNumber;
      if (!isAgentUser && normalizedGstNumber)
        user.gstNumber = normalizedGstNumber;
      if (panNumber) user.panNumber = panNumber;
      if (normalizedBankName) user.bankName = normalizedBankName;
      if (normalizedAccountHolderName)
        user.accountHolderName = normalizedAccountHolderName;
      if (normalizedAccountNumber) user.accountNumber = normalizedAccountNumber;
      if (normalizedIfscCode) user.ifscCode = normalizedIfscCode;

      const kycFolder = `lucent/kyc/${String(user._id)}`;
      const maybeUploadKycFile = async (fieldName) => {
        const selectedFile = files?.[fieldName]?.[0];
        if (!selectedFile) return null;
        return uploadFileToCloudinary(selectedFile, { folder: kycFolder });
      };

      const [
        aadharDocUrl,
        aadharBackDocUrl,
        drugLicenseDocUrl,
        gstDocUrl,
        panDocUrl,
        shopImageUrl,
        cancelChequeDocUrl,
      ] = await Promise.all([
        maybeUploadKycFile("aadharDoc"),
        maybeUploadKycFile("aadharBackDoc"),
        maybeUploadKycFile("drugLicenseDoc"),
        maybeUploadKycFile("gstDoc"),
        maybeUploadKycFile("panDoc"),
        maybeUploadKycFile("shopImage"),
        maybeUploadKycFile("cancelChequeDoc"),
      ]);

      if (aadharDocUrl) user.aadharDoc = aadharDocUrl;
      if (aadharBackDocUrl) user.aadharBackDoc = aadharBackDocUrl;
      user.drugLicenseDoc = drugLicenseDocUrl || user.drugLicenseDoc;
      user.gstDoc = gstDocUrl || user.gstDoc;
      if (panDocUrl) user.panDoc = panDocUrl;
      user.shopImage = shopImageUrl || user.shopImage;
      if (cancelChequeDocUrl) user.cancelChequeDoc = cancelChequeDocUrl;

      user.kyc = "PENDING";
      await recordKycHistory({
        user,
        status: "PENDING",
        event: "SUBMITTED",
        changedBy: req.user?._id,
      });
      await user.save();

      const agent = await Agent.findOne({ user: user._id });
      if (agent) {
        agent.aadharNumber = user.aadharNumber;
        agent.panNumber = user.panNumber;
        agent.gstNumber = user.gstNumber;
        agent.bankName = user.bankName;
        agent.accountHolderName = user.accountHolderName;
        agent.accountNumber = user.accountNumber;
        agent.ifscCode = user.ifscCode;
        agent.kycStatus = "PENDING";
        if (aadharDocUrl) agent.aadharDoc = aadharDocUrl;
        if (aadharBackDocUrl) agent.aadharBackDoc = aadharBackDocUrl;
        if (panDocUrl) agent.panDoc = panDocUrl;
        if (cancelChequeDocUrl) agent.cancelChequeDoc = cancelChequeDocUrl;
        if (gstDocUrl) agent.gstDoc = gstDocUrl;
        await agent.save();
      }

      const userObj = user.toObject();
      delete userObj.password;

      res.json({ message: "KYC submitted successfully", user: userObj });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

// ----------------------
// Get commission summary + history (MR app; uses Agent + Commission)
// ----------------------
router.get("/commission", protect, requireAgent, async (req, res) => {
  try {
    const agent = await Agent.findOne({ user: req.user._id });
    if (!agent) {
      return res.json({ totalEarned: 0, pending: 0, entries: [] });
    }
    const Commission = (await import("../model/Commission.js")).default;
    const entries = await Commission.find({ agent: agent._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const fromEntries = entries
      .filter((e) => e.status === "CREDITED" || e.status === "PAID_OUT")
      .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    let totalEarned = Number(agent.totalEarned) || 0;
    if (fromEntries > totalEarned) {
      totalEarned = fromEntries;
      agent.totalEarned = totalEarned;
      await agent.save().catch(() => {});
    }

    res.json({
      totalEarned,
      pending: agent.totalPending ?? 0,
      entries: entries.map((e) => ({
        _id: e._id,
        amount: e.amount,
        type: e.type,
        description: e.description,
        status: e.status,
        createdAt: e.createdAt,
      })),
    });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});


// ----------------------
// Get my profile (includes referralCode, referredBy)
// For agents: ensure referralCode is set from Agent if missing on User
// ----------------------
router.get("/me", protect, async (req, res) => {
  try {
    let user = await User.findById(req.user._id)
      .select("-password")
      .populate("referredBy", "name referralCode");
    if (!user) return res.status(404).json({ message: "User not found" });

    const userObj = user.toObject();

    if (user.role === "agent") {
      const agent = await Agent.findOne({ user: user._id });
      if (agent) {
        userObj.agentProfile = agent.toObject();
        // Sync missing referralCode/kyc if needed
        if (!userObj.referralCode && agent.referralCode) {
          user.referralCode = agent.referralCode;
          await user.save();
          userObj.referralCode = agent.referralCode;
        }
      }
    }

    if (userObj.role === "admin") {
      const canAccessPrimaryAdmin = await hasPrimaryAdminAccess(user);
      if (canAccessPrimaryAdmin && !user.isPrimaryAdmin) {
        user.isPrimaryAdmin = true;
        await user.save();
        userObj.isPrimaryAdmin = true;
      } else {
        userObj.isPrimaryAdmin = canAccessPrimaryAdmin;
      }
      userObj.primaryAdminEmail = await getPrimaryAdminEmail();
    }

    res.json(userObj);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// ----------------------
// Update my profile (name, email, phone)
// ----------------------
router.put("/me", protect, async (req, res) => {
  try {
    const { name, email, phone } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });
    const wasPrimaryAdmin = await hasPrimaryAdminAccess(user);

    const trimmedName = String(name || "").trim();
    const normalizedEmail = normalizeEmail(email);
    const normalizedPhone = normalizePhone(phone);

    if (trimmedName) user.name = trimmedName;

    if (normalizedEmail) {
      const existing = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: user._id },
      });
      if (existing)
        return res.status(400).json({ message: "Email already in use" });
      user.email = normalizedEmail;
    }

    if (normalizedPhone) {
      const existingPhone = await User.findOne({
        phone: normalizedPhone,
        _id: { $ne: user._id },
      });
      if (existingPhone)
        return res.status(400).json({ message: "Phone already in use" });
      user.phone = normalizedPhone;
    }

    if (wasPrimaryAdmin) {
      user.isPrimaryAdmin = true;
    }

    await user.save();
    const userObj = user.toObject();
    delete userObj.password;
    if (userObj.role === "admin") {
      userObj.isPrimaryAdmin = isPrimaryAdminUser(userObj);
      userObj.primaryAdminEmail = await getPrimaryAdminEmail();
    }
    res.json(userObj);
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// ----------------------
// Get all users (admin only)
// ----------------------
router.get("/users", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const users = await User.find()
      .select("-password")
      .populate("referredBy", "name referralCode")
      .sort({ createdAt: -1 });
    res.json({ total: users.length, users });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
});

// ----------------------
// Get deleted users history (admin only)
// ----------------------
router.get(
  "/users/deleted-history",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const limit = Math.min(Number(req.query.limit) || 50, 200);
      const history = await DeletedUserHistory.find()
        .sort({ deletedAt: -1 })
        .limit(limit)
        .lean();
      res.json({ total: history.length, history });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

// ----------------------
// Delete user (admin only)
// ----------------------
router.delete(
  "/users/:userId",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const { userId } = req.params;
      if (String(req.user?._id) === String(userId)) {
        return res
          .status(400)
          .json({ message: "You cannot delete your own admin account" });
      }

      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      if (user.role === "agent") {
        const Agent = (await import("../model/Agent.js")).default;
        await Agent.deleteOne({ user: user._id });
      }

      await DeletedUserHistory.create({
        deletedUserId: String(user._id),
        name: user.name || "",
        email: user.email || "",
        phone: user.phone || "",
        role: user.role || "",
        kyc: user.kyc || "",
        isBlocked: !!user.isBlocked,
        deletedBy: req.user?._id || null,
        deletedByEmail: req.user?.email || "",
        deletedAt: new Date(),
      });

      await User.deleteOne({ _id: user._id });
      res.json({ message: "User deleted successfully" });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

// ----------------------
// Block or unblock user (admin only)
// ----------------------
router.patch(
  "/users/:userId/block",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const { userId } = req.params;
      const { isBlocked, reason } = req.body;

      if (typeof isBlocked !== "boolean") {
        return res.status(400).json({ message: "isBlocked must be boolean" });
      }
      if (isBlocked && !String(reason || "").trim()) {
        return res.status(400).json({ message: "Block reason is required" });
      }
      if (String(req.user?._id) === String(userId) && isBlocked) {
        return res
          .status(400)
          .json({ message: "You cannot block your own account" });
      }

      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      user.isBlocked = isBlocked;
      user.blockReason = isBlocked ? String(reason || "").trim() : "";
      await user.save();

      res.json({
        message: isBlocked
          ? "User blocked successfully"
          : "User unblocked successfully",
        user: stripPassword(user),
      });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

// ----------------------
// Update KYC status (admin only)
// ----------------------
router.put(
  "/kyc-status/:userId",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      let status = req.body?.status ?? req.body?.kycStatus;
      const rejectionReason = String(req.body?.rejectionReason || "").trim();
      if (status === undefined && typeof req.body?.isVerified === "boolean")
        status = req.body.isVerified ? "APPROVED" : "REJECTED";
      const valid = ["APPROVED", "REJECTED", "PENDING", "BLANK"];
      if (!status || !valid.includes(status))
        return res
          .status(400)
          .json({ message: `Status must be one of: ${valid.join(", ")}` });
      if (status === "REJECTED" && !rejectionReason) {
        return res.status(400).json({
          message: "Rejection reason is required for REJECTED status",
        });
      }

      const user = await User.findById(req.params.userId);
      if (!user) return res.status(404).json({ message: "User not found" });

      const wasApproved = user.kyc === "APPROVED";
      user.kyc = status;
      user.isVerified = status === "APPROVED";
      user.kycRejectionReason = status === "REJECTED" ? rejectionReason : "";
      await recordKycHistory({
        user,
        status,
        event: "STATUS_CHANGE",
        rejectionReason,
        changedBy: req.user?._id,
      });
      await user.save();

      // Referral rewards when KYC approved first time (referee = user whose KYC was just approved)
      // R→R: both get ₹50; MR→R: MR ₹500, retailer ₹50; MR→MR: both MRs get ₹700
      if (
        status === "APPROVED" &&
        !wasApproved &&
        user.referredBy &&
        !user.referralBonusCredited
      ) {
        const Wallet = (await import("../model/Wallet.js")).default;
        const Config = (await import("../model/Config.js")).default;
        const Commission = (await import("../model/Commission.js")).default;
        const Agent = (await import("../model/Agent.js")).default;
        const configDoc = await Config.findOne({ key: "referralRewards" });
        const rewards =
          configDoc?.value && typeof configDoc.value === "object"
            ? {
                retailerReferrer: 50,
                retailerReferee: 50,
                mrToRetailerMr: 50,
                mrToRetailerRetailer: 50,
                mrToMr: 0,
                mrToMrReferrer: 0,
                mrToMrReferee: 0,
                ...configDoc.value,
              }
            : {
                retailerReferrer: 50,
                retailerReferee: 50,
                mrToRetailerMr: 50,
                mrToRetailerRetailer: 50,
                mrToMr: 0,
                mrToMrReferrer: 0,
                mrToMrReferee: 0,
              };
        const referrerId = user.referredBy?._id ?? user.referredBy;
        const refereeId = user._id;
        const refereeName = user.name || user.phone || "User";

        const creditWallet = async (userId, amount, desc) => {
          if (!amount || amount <= 0) return;
          let w = await Wallet.findOne({ user: userId });
          if (!w) w = await Wallet.create({ user: userId, balance: 0 });
          const newBal = (w.balance ?? 0) + amount;
          w.balance = newBal;
          w.transactions.push({
            amount,
            type: "CREDIT",
            description: desc,
            reference: `REF-${refereeId}`,
            balanceAfter: newBal,
          });
          await w.save();
        };

        const referrer = await User.findById(referrerId);
        const referrerAgent = referrer
          ? await Agent.findOne({ user: referrerId })
          : null;
        const refereeAgent = await Agent.findOne({ user: refereeId });

        if (referrerAgent && refereeAgent) {
          // MR → MR: separate amounts for referrer and new MR
          const refAmt = Number(rewards.mrToMrReferrer ?? rewards.mrToMr) || 0;
          const newAmt = Number(rewards.mrToMrReferee ?? rewards.mrToMr) || 0;

          if (refAmt > 0) {
            const referrerName =
              (referrer && (referrer.name || referrer.phone)) || "MR";

            // Referrer MR
            referrerAgent.totalEarned =
              (referrerAgent.totalEarned || 0) + refAmt;
            await referrerAgent.save();
            await Commission.create({
              agent: referrerAgent._id,
              amount: refAmt,
              type: "REFERRAL",
              description: `Referred MR: ${refereeName}`,
              status: "CREDITED",
              reference: String(refereeId),
            });
            await creditWallet(
              referrerId,
              refAmt,
              "Referral bonus (MR referred)",
            );
          }

          if (newAmt > 0) {
            const referrerName =
              (referrer && (referrer.name || referrer.phone)) || "MR";

            // New MR (referee)
            refereeAgent.totalEarned = (refereeAgent.totalEarned || 0) + newAmt;
            await refereeAgent.save();
            await Commission.create({
              agent: refereeAgent._id,
              amount: newAmt,
              type: "BONUS",
              description: `Signup bonus via MR referral: ${referrerName}`,
              status: "CREDITED",
              reference: String(referrerId),
            });
            await creditWallet(
              refereeId,
              newAmt,
              "Referral bonus (Joined with MR referral)",
            );
          }
        } else if (referrerAgent && !refereeAgent) {
          // MR → Retailer: MR gets ₹500, retailer gets ₹50 (Commission + Wallet for both)
          const mrAmt = Number(rewards.mrToRetailerMr) || 0;
          const retailAmt = Number(rewards.mrToRetailerRetailer) || 0;
          if (mrAmt > 0) {
            referrerAgent.retailersOnboarded =
              (referrerAgent.retailersOnboarded || 0) + 1;
            referrerAgent.totalEarned =
              (referrerAgent.totalEarned || 0) + mrAmt;
            await referrerAgent.save();
            await Commission.create({
              agent: referrerAgent._id,
              amount: mrAmt,
              type: "REFERRAL",
              description: `Retailer KYC approved: ${refereeName}`,
              status: "CREDITED",
              reference: String(refereeId),
            });
            await creditWallet(
              referrerId,
              mrAmt,
              "Referral bonus (Retailer KYC approved)",
            );
          }
          if (retailAmt > 0) {
            await creditWallet(
              refereeId,
              retailAmt,
              "Referral bonus (KYC completed)",
            );
          }
        } else {
          // Retailer → Retailer: both get ₹50
          const referrerAmt = Number(rewards.retailerReferrer) || 0;
          const refereeAmt = Number(rewards.retailerReferee) || 0;
          if (referrerAmt > 0) {
            await creditWallet(
              referrerId,
              referrerAmt,
              "Referral bonus (KYC completed)",
            );
          }
          if (refereeAmt > 0) {
            await creditWallet(
              refereeId,
              refereeAmt,
              "Referral bonus (KYC completed)",
            );
          }
        }

        user.referralBonusCredited = true;
        await user.save();
      }

      const obj = user.toObject();
      delete obj.password;

      res.json({ message: "KYC status updated", user: obj });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

// ----------------------
// Admin: reprocess referral reward for a user (e.g. KYC was approved but reward was not credited)
// ----------------------

router.post(
  "/reprocess-referral-reward/:userId",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const user = await User.findById(req.params.userId);
      if (!user) return res.status(404).json({ message: "User not found" });
      if (user.kyc !== "APPROVED")
        return res.status(400).json({ message: "User KYC is not APPROVED" });
      if (!user.referredBy)
        return res
          .status(400)
          .json({ message: "User was not referred by anyone" });
      if (user.referralBonusCredited)
        return res
          .status(400)
          .json({ message: "Referral bonus already credited for this user" });

      const Wallet = (await import("../model/Wallet.js")).default;
      const Config = (await import("../model/Config.js")).default;
      const Commission = (await import("../model/Commission.js")).default;
      const Agent = (await import("../model/Agent.js")).default;
      const configDoc = await Config.findOne({ key: "referralRewards" });
      const rewards =
        configDoc?.value && typeof configDoc.value === "object"
          ? {
              retailerReferrer: 50,
              retailerReferee: 50,
              mrToRetailerMr: 50,
              mrToRetailerRetailer: 50,
              mrToMr: 0,
              ...configDoc.value,
            }
          : {
              retailerReferrer: 50,
              retailerReferee: 50,
              mrToRetailerMr: 50,
              mrToRetailerRetailer: 50,
              mrToMr: 0,
            };
      const referrerId = user.referredBy?._id ?? user.referredBy;
      const refereeId = user._id;
      const refereeName = user.name || user.phone || "User";

      const creditWallet = async (userId, amount, desc) => {
        if (!amount || amount <= 0) return;
        let w = await Wallet.findOne({ user: userId });
        if (!w) w = await Wallet.create({ user: userId, balance: 0 });
        const newBal = (w.balance ?? 0) + amount;
        w.balance = newBal;
        w.transactions.push({
          amount,
          type: "CREDIT",
          description: desc,
          reference: `REF-${refereeId}`,
          balanceAfter: newBal,
        });
        await w.save();
      };

      const referrer = await User.findById(referrerId);
      const referrerAgent = referrer
        ? await Agent.findOne({ user: referrerId })
        : null;
      const refereeAgent = await Agent.findOne({ user: refereeId });

      if (referrerAgent && refereeAgent) {
        const amt = Number(rewards.mrToMr) || 0;
        if (amt > 0) {
          const referrerName =
            (referrer && (referrer.name || referrer.phone)) || "MR";

          // Referrer MR
          referrerAgent.totalEarned = (referrerAgent.totalEarned || 0) + amt;
          await referrerAgent.save();
          await Commission.create({
            agent: referrerAgent._id,
            amount: amt,
            type: "REFERRAL",
            description: `Referred MR: ${refereeName}`,
            status: "CREDITED",
            reference: String(refereeId),
          });
          await creditWallet(referrerId, amt, "Referral bonus (MR referred)");

          // New MR (referee)
          refereeAgent.totalEarned = (refereeAgent.totalEarned || 0) + amt;
          await refereeAgent.save();
          await Commission.create({
            agent: refereeAgent._id,
            amount: amt,
            type: "BONUS",
            description: `Signup bonus via MR referral: ${referrerName}`,
            status: "CREDITED",
            reference: String(referrerId),
          });
          await creditWallet(
            refereeId,
            amt,
            "Referral bonus (Joined with MR referral)",
          );
        }
      } else if (referrerAgent && !refereeAgent) {
        const mrAmt = Number(rewards.mrToRetailerMr) || 0;
        const retailAmt = Number(rewards.mrToRetailerRetailer) || 0;
        if (mrAmt > 0) {
          referrerAgent.retailersOnboarded =
            (referrerAgent.retailersOnboarded || 0) + 1;
          referrerAgent.totalEarned = (referrerAgent.totalEarned || 0) + mrAmt;
          await referrerAgent.save();
          await Commission.create({
            agent: referrerAgent._id,
            amount: mrAmt,
            type: "REFERRAL",
            description: `Retailer KYC approved: ${refereeName}`,
            status: "CREDITED",
            reference: String(refereeId),
          });
          await creditWallet(
            referrerId,
            mrAmt,
            "Referral bonus (Retailer KYC approved)",
          );
        }
        if (retailAmt > 0) {
          await creditWallet(
            refereeId,
            retailAmt,
            "Referral bonus (KYC completed)",
          );
        }
      } else {
        const referrerAmt = Number(rewards.retailerReferrer) || 0;
        const refereeAmt = Number(rewards.retailerReferee) || 0;
        if (referrerAmt > 0) {
          await creditWallet(
            referrerId,
            referrerAmt,
            "Referral bonus (KYC completed)",
          );
        }
        if (refereeAmt > 0) {
          await creditWallet(
            refereeId,
            refereeAmt,
            "Referral bonus (KYC completed)",
          );
        }
      }

      user.referralBonusCredited = true;
      await user.save();

      res.json({
        message: "Referral reward credited successfully",
        credited: true,
        user: {
          _id: user._id,
          referralBonusCredited: user.referralBonusCredited,
        },
      });
    } catch (error) {
      res.status(500).json({ message: "Server error" });
    }
  },
);

// ----------------------
// KYC history with document links (admin only)
// ----------------------
router.get(
  "/kyc-history",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const users = await User.find({ role: { $in: ["user", "agent"] } })
        .select(
          "name shopName email phone role kyc kycRejectionReason updatedAt createdAt aadharDoc aadharBackDoc drugLicenseDoc gstDoc panDoc shopImage cancelChequeDoc kycHistory",
        )
        .populate("kycHistory.changedBy", "name email phone role")
        .sort({ updatedAt: -1 });

      const payload = users.map((user) => {
        const docs = buildKycDocumentsSnapshot(user);
        const hasAnyDocument = Object.values(docs).some(Boolean);
        const history = Array.isArray(user.kycHistory)
          ? [...user.kycHistory].sort(
              (a, b) =>
                new Date(b?.changedAt || 0).getTime() -
                new Date(a?.changedAt || 0).getTime(),
            )
          : [];

        return {
          _id: user._id,
          name: user.name || "",
          email: user.email || "",
          phone: user.phone || "",
          role: user.role || "user",
          currentStatus: user.kyc || "BLANK",
          currentRejectionReason: user.kycRejectionReason || "",
          hasAnyDocument,
          documents: docs,
          history,
          updatedAt: user.updatedAt,
          createdAt: user.createdAt,
        };
      });

      res.json({ success: true, users: payload });
    } catch (error) {
      res
        .status(500)
        .json({ success: false, message: "Failed to fetch KYC history" });
    }
  },
);

// ----------------------
// Delete all KYC documents for a user (admin only)
// ----------------------
// ----------------------
// Request account deletion
// ----------------------
// ----------------------
// Instant account deletion (requested by user)
// ----------------------
router.post("/request-deletion", protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    // Save to history before deletion
    await DeletedUserHistory.create({
      deletedUserId: user._id.toString(),
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      kyc: user.kyc,
      isBlocked: user.isBlocked,
      deletedBy: user._id, // Self-deleted
      deletedByEmail: user.email,
      deletedAt: new Date(),
    });

    // Delete the user
    await User.findByIdAndDelete(user._id);

    // Optionally: Delete sessions
    await Session.deleteMany({ userId: user._id });

    res.json({
      success: true,
      message: "Your account has been permanently deleted.",
    });
  } catch (error) {
    console.error("Deletion error:", error);
    res.status(500).json({ success: false, message: "Failed to delete account" });
  }
});

// ----------------------
// Get Deleted Users History (Admin only)
// ----------------------
router.get("/deleted-users", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const history = await DeletedUserHistory.find().sort({ deletedAt: -1 });
    res.json({ success: true, data: history });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch deletion history" });
  }
});

router.delete(
  "/kyc-documents/:userId",
  protect,
  authorizeRoles("admin"),
  async (req, res) => {
    try {
      const user = await User.findById(req.params.userId);
      if (!user) {
        return res
          .status(404)
          .json({ success: false, message: "User not found" });
      }

      const previousDocuments = buildKycDocumentsSnapshot(user);
      const deletions = await Promise.all(
        KYC_DOCUMENT_FIELDS.map(async (field) => {
          const value = String(user?.[field] || "").trim();
          if (!value) return { field, deleted: false, reason: "empty" };
          const result = await deleteCloudinaryAssetByUrl(value);
          user[field] = "";
          return { field, ...result };
        }),
      );

      await recordKycHistory({
        user,
        status: user.kyc || "BLANK",
        event: "DOCS_DELETED",
        rejectionReason: "KYC documents deleted by admin",
        changedBy: req.user?._id,
      });

      await user.save();

      res.json({
        success: true,
        message: "KYC documents deleted",
        previousDocuments,
        deletions,
        user: stripPassword(user),
      });
    } catch (error) {
      res
        .status(500)
        .json({ success: false, message: "Failed to delete KYC documents" });
    }
  },
);

export default router;
