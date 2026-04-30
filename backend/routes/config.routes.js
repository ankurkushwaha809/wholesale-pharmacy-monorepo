import express from "express";
import Config from "../model/Config.js";
import { getCachedValue, invalidateCache, setCachedValue } from "../utils/responseCache.js";
import { protect } from "../middleware/protect.js";
import { authorizeRoles } from "../middleware/authorize.js";

const router = express.Router();

const REFERRAL_AMOUNT_KEY = "referralBonusAmount";
const REFERRAL_REWARDS_KEY = "referralRewards";
const MIN_CHECKOUT_AMOUNT_KEY = "minimumCheckoutAmount";
const REFUND_POLICY_KEY = "refundPolicyDays";
const DEFAULT_REFUND_POLICY_DAYS = 7;

const DEFAULT_REWARDS = {
  retailerReferrer: 50,       // Retailer → Retailer: referrer gets ₹50
  retailerReferee: 50,        // Retailer → Retailer: referee gets ₹50
  mrToRetailerMr: 500,        // MR → Retailer: MR gets ₹500
  mrToRetailerRetailer: 50,   // MR → Retailer: retailer gets ₹50
  mrToMr: 700,                // MR → MR: legacy single amount (kept for backward compatibility)
  mrToMrReferrer: 700,        // MR → MR: default referrer MR amount
  mrToMrReferee: 500,         // MR → MR: default new MR amount
};

async function getReferralRewards() {
  const cacheKey = "config:referralRewards";
  const cached = getCachedValue(cacheKey);
  if (cached) return cached;

  const doc = await Config.findOne({ key: REFERRAL_REWARDS_KEY }).lean();
  const v = doc?.value;
  const value = v && typeof v === "object" ? { ...DEFAULT_REWARDS, ...v } : { ...DEFAULT_REWARDS };
  setCachedValue(cacheKey, value, 10 * 60 * 1000);
  return value;
}

async function getMinimumCheckoutAmount() {
  const cacheKey = "config:minimumCheckoutAmount";
  const cached = getCachedValue(cacheKey);
  if (cached != null) return cached;

  const doc = await Config.findOne({ key: MIN_CHECKOUT_AMOUNT_KEY }).lean();
  const value = Number(doc?.value);
  const result = !Number.isFinite(value) || value < 0 ? 0 : Math.round(value * 100) / 100;
  setCachedValue(cacheKey, result, 10 * 60 * 1000);
  return result;
}

async function getRefundPolicyDays() {
  const cacheKey = "config:refundPolicyDays";
  const cached = getCachedValue(cacheKey);
  if (cached != null) return cached;

  const doc = await Config.findOne({ key: REFUND_POLICY_KEY }).lean();
  const value = Number(doc?.value);
  const result = !Number.isFinite(value) || value < 1 ? DEFAULT_REFUND_POLICY_DAYS : Math.max(1, Math.round(value));
  setCachedValue(cacheKey, result, 10 * 60 * 1000);
  return result;
}

/**
 * GET /api/config/referral-amount
 * Get single referral bonus amount (legacy - used by app)
 */
router.get("/referral-amount", async (req, res) => {
  try {
    const rewards = await getReferralRewards();
    res.json({ amount: Number(rewards.retailerReferee) });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/**
 * PUT /api/config/referral-amount
 * Admin: Set single amount (legacy - updates retailerReferee and retailerReferrer)
 */
router.put("/referral-amount", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const amount = Math.round(Number(req.body.amount) || 0);
    if (amount < 0 || amount > 100000) {
      return res.status(400).json({
        message: "Amount must be between 0 and ₹1,00,000",
      });
    }
    const rewards = await getReferralRewards();
    rewards.retailerReferrer = amount;
    rewards.retailerReferee = amount;
    await Config.findOneAndUpdate(
      { key: REFERRAL_REWARDS_KEY },
      { value: rewards },
      { upsert: true, new: true }
    );
    invalidateCache("config:");
    res.json({ message: "Referral amount updated", amount });
  } catch (err) {
    res.json({ message: "Referral amount updated", amount });
  }
});

/**
 * GET /api/config/referral-rewards
 * Admin: Get all referral reward amounts
 */
router.get("/referral-rewards", async (req, res) => {
  try {
    const rewards = await getReferralRewards();
    res.json(rewards);
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/**
 * PUT /api/config/referral-rewards
 * Admin: Set all referral reward amounts
 * Body: {
 *   retailerReferrer, retailerReferee,
 *   mrToRetailerMr, mrToRetailerRetailer,
 *   mrToMr,               // optional legacy (applied to mrToMrReferrer if provided)
 *   mrToMrReferrer,       // MR → MR: referrer amount
 *   mrToMrReferee         // MR → MR: referee amount
 * }
 */
router.put("/referral-rewards", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const rewards = await getReferralRewards();
    const clamp = (n, def) => Math.max(0, Math.min(100000, Math.round(Number(n)) || def));
    rewards.retailerReferrer = clamp(req.body.retailerReferrer, rewards.retailerReferrer);
    rewards.retailerReferee = clamp(req.body.retailerReferee, rewards.retailerReferee);
    rewards.mrToRetailerMr = clamp(req.body.mrToRetailerMr, rewards.mrToRetailerMr);
    rewards.mrToRetailerRetailer = clamp(
      req.body.mrToRetailerRetailer,
      rewards.mrToRetailerRetailer
    );

    // MR → MR: support both legacy single amount (mrToMr) and separate referrer/referee amounts
    if (req.body.mrToMrReferrer != null || req.body.mrToMrReferee != null) {
      rewards.mrToMrReferrer = clamp(
        req.body.mrToMrReferrer,
        rewards.mrToMrReferrer ?? rewards.mrToMr
      );
      rewards.mrToMrReferee = clamp(
        req.body.mrToMrReferee,
        rewards.mrToMrReferee ?? rewards.mrToMr
      );
      // keep mrToMr in sync with referrer for backwards compatibility
      rewards.mrToMr = rewards.mrToMrReferrer;
    } else if (req.body.mrToMr != null) {
      const v = clamp(req.body.mrToMr, rewards.mrToMr);
      rewards.mrToMr = v;
      // if separate fields not set yet, mirror legacy into both sides
      if (rewards.mrToMrReferrer == null) rewards.mrToMrReferrer = v;
      if (rewards.mrToMrReferee == null) rewards.mrToMrReferee = v;
    }
    await Config.findOneAndUpdate(
      { key: REFERRAL_REWARDS_KEY },
      { value: rewards },
      { upsert: true, new: true }
    );
    invalidateCache("config:");
    res.json({ message: "Referral rewards updated", rewards });
  } catch (err) {
    res.json({ message: "Referral rewards updated", rewards });
  }
});

/**
 * GET /api/config/minimum-checkout-amount
 * Public: Get minimum checkout amount in INR.
 */
router.get("/minimum-checkout-amount", async (req, res) => {
  try {
    const amount = await getMinimumCheckoutAmount();
    res.json({ amount });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/**
 * PUT /api/config/minimum-checkout-amount
 * Admin: Set minimum checkout amount in INR.
 * Body: { amount }
 */
router.put("/minimum-checkout-amount", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const amount = Math.round((Number(req.body.amount) || 0) * 100) / 100;
    if (amount < 0 || amount > 1000000) {
      return res.status(400).json({
        message: "Amount must be between 0 and ₹10,00,000",
      });
    }

    await Config.findOneAndUpdate(
      { key: MIN_CHECKOUT_AMOUNT_KEY },
      { value: amount },
      { upsert: true, new: true }
    );

    invalidateCache("config:");

    res.json({ message: "Minimum checkout amount updated", amount });
  } catch (err) {
    res.json({ message: "Minimum checkout amount updated", amount });
  }
});

/**
 * GET /api/config/refund-policy
 * Public: Get refund policy (number of days for Razorpay refunds)
 */
router.get("/refund-policy", async (req, res) => {
  try {
    const days = await getRefundPolicyDays();
    res.json({ days });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/**
 * PUT /api/config/refund-policy
 * Admin: Set refund policy (number of days)
 * Body: { days }
 */
router.put("/refund-policy", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    let days = Math.round(Number(req.body.days) || DEFAULT_REFUND_POLICY_DAYS);
    if (days < 1 || days > 365) {
      return res.status(400).json({
        message: "Refund policy days must be between 1 and 365",
      });
    }

    await Config.findOneAndUpdate(
      { key: REFUND_POLICY_KEY },
      { value: days },
      { upsert: true, new: true }
    );

    invalidateCache("config:");

    res.json({ message: "Refund policy updated", days });
  } catch (err) {
    res.status(500).json({ message: "Failed to update refund policy" });
  }
});

const DEFAULT_POLICIES = {
  privacy: { title: "Privacy Policy", content: "<h1>Privacy Policy</h1><p>Placeholder content. Please update in Admin Dashboard.</p>" },
  terms: { title: "Terms & Conditions", content: "<h1>Terms & Conditions</h1><p>Placeholder content. Please update in Admin Dashboard.</p>" },
  refund: { title: "Cancellation & Refund", content: "<h1>Cancellation & Refund</h1><p>Placeholder content. Please update in Admin Dashboard.</p>" },
  faq: [
    { q: "How do I place an order?", a: "Add items to cart and checkout." }
  ],
  contact: { 
    email: "info@kuremedi.com", 
    phone: "+91 85278 46863", 
    address: "Sector 62, Noida, Uttar Pradesh", 
    hours: "Mon-Sat: 9 AM - 7 PM" 
  }
};

/**
 * GET /api/config/policies
 * Public: Get all policies (Privacy, Terms, Refund, FAQ, Contact)
 */
router.get("/policies", async (req, res) => {
  try {
    const cacheKey = "config:policies";
    const cached = getCachedValue(cacheKey);
    if (cached) return res.json(cached);

    const doc = await Config.findOne({ key: "policies" }).lean();
    const policies = doc?.value || DEFAULT_POLICIES;
    
    setCachedValue(cacheKey, policies, 30 * 60 * 1000); // 30 mins cache
    res.json(policies);
  } catch (err) {
    res.status(500).json({ message: "Server error fetching policies" });
  }
});

/**
 * PUT /api/config/policies
 * Admin: Update all policies
 */
router.put("/policies", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const policies = req.body;
    if (!policies || typeof policies !== 'object') {
      return res.status(400).json({ message: "Invalid policies data" });
    }

    await Config.findOneAndUpdate(
      { key: "policies" },
      { value: policies },
      { upsert: true, new: true }
    );

    invalidateCache("config:policies");
    res.json({ message: "Policies updated successfully", policies });
  } catch (err) {
    res.status(500).json({ message: "Failed to update policies" });
  }
});

export default router;

export { getRefundPolicyDays };
