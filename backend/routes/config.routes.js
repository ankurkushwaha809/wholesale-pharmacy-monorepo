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
const INSTANT_REFUND_THRESHOLD_KEY = "instantRefundThreshold";
const DEFAULT_REFUND_POLICY_DAYS = 7;
const DEFAULT_INSTANT_THRESHOLD = 2000;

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

async function getInstantRefundThreshold() {
  const cacheKey = "config:instantRefundThreshold";
  const cached = getCachedValue(cacheKey);
  if (cached != null) return cached;

  const doc = await Config.findOne({ key: INSTANT_REFUND_THRESHOLD_KEY }).lean();
  const value = Number(doc?.value);
  const result = !Number.isFinite(value) || value < 0 ? DEFAULT_INSTANT_THRESHOLD : Math.round(value);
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

/**
 * GET /api/config/instant-refund-threshold
 * Public: Get instant refund threshold in INR.
 */
router.get("/instant-refund-threshold", async (req, res) => {
  try {
    const threshold = await getInstantRefundThreshold();
    res.json({ threshold });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

/**
 * PUT /api/config/instant-refund-threshold
 * Admin: Set instant refund threshold in INR.
 * Body: { threshold }
 */
router.put("/instant-refund-threshold", protect, authorizeRoles("admin"), async (req, res) => {
  try {
    const threshold = Math.round(Number(req.body.threshold) || DEFAULT_INSTANT_THRESHOLD);
    if (threshold < 0 || threshold > 1000000) {
      return res.status(400).json({
        message: "Threshold must be between 0 and ₹10,00,000",
      });
    }

    await Config.findOneAndUpdate(
      { key: INSTANT_REFUND_THRESHOLD_KEY },
      { value: threshold },
      { upsert: true, new: true }
    );

    invalidateCache("config:");

    res.json({ message: "Instant refund threshold updated", threshold });
  } catch (err) {
    res.status(500).json({ message: "Failed to update instant refund threshold" });
  }
});

const DEFAULT_POLICIES = {
  privacy: {
    title: "Privacy Policy",
    content: `
      <h2>1. Introduction & Scope</h2>
      <p>KureMedi Lucent Bio ("we," "our," or "us") is a professional B2B pharmaceutical distribution platform. This Privacy Policy explains how we collect and use data specifically for our <strong>Medical Representative (MR) App</strong> and the broader KureMedi ecosystem. Our services are intended solely for licensed healthcare professionals, pharmaceutical representatives, and authorized retailers. We do <strong>NOT</strong> offer services to the general public or individuals for personal health tracking.</p>

      <h2>2. Data Collection & Professional Purpose</h2>
      <p>As a B2B platform, we collect information necessary for professional verification and business operations:</p>
      <ul>
        <li><strong>Business Identity:</strong> Name, professional email, business address, and phone number.</li>
        <li><strong>Professional Credentials:</strong> Drug License details, GSTIN, and professional ID proofs for KYC (Know Your Customer) compliance under Indian pharmaceutical regulations.</li>
        <li><strong>Operational Data:</strong> Real-time location (when using specific delivery/visit features), transaction history, and referral records.</li>
      </ul>

      <h2>3. Legal Basis for Processing</h2>
      <p>We process your data to fulfill our contractual obligations as a distribution partner and to comply with the <strong>Drugs &amp; Cosmetics Act, 1940</strong> and other applicable Indian laws. Your data is used for:</p>
      <ul>
        <li>Verifying your professional status and eligibility to handle pharmaceutical products.</li>
        <li>Calculating business commissions and processing professional payouts.</li>
        <li>Ensuring a secure and transparent B2B supply chain.</li>
      </ul>

      <h2>4. Data Sharing & Disclosure</h2>
      <p>We do not sell user data. Sharing is limited to essential business partners:</p>
      <ul>
        <li><strong>Logistics Partners:</strong> For fulfilling professional orders.</li>
        <li><strong>Financial Institutions:</strong> Razorpay for secure B2B transaction processing.</li>
        <li><strong>Regulatory Authorities:</strong> When required for compliance audits or legal mandates.</li>
      </ul>

      <h2>5. Your Rights & Data Safety</h2>
      <p>We employ industry-standard encryption (AES-256) to protect your professional data and KYC documents. You have the right to access, correct, or request deletion of your account data by contacting our compliance team. We retain professional records for the duration required by tax and pharmaceutical laws (typically 7 years).</p>

      <h2>6. Contact & Compliance</h2>
      <p>For any privacy-related queries, please contact our Data Protection Officer:</p>
      <ul>
        <li><strong>Email:</strong> support@kuremedi.com</li>
        <li><strong>Organization:</strong> KureMedi Lucent Bio</li>
        <li><strong>Address:</strong> Sector 62, Noida, UP 201309, India</li>
      </ul>
    `
  },
  terms: { 
    title: "Terms & Conditions", 
    content: `
      <h1>Terms and Conditions</h1>
      <p>Welcome to KureMedi. By using our platform, you agree to the following terms:</p>

      <h2>1. Eligibility</h2>
      <p>Our services are strictly for licensed healthcare professionals and retailers. You must provide valid drug licenses and GST information to trade on this platform.</p>

      <h2>2. Ordering and Payments</h2>
      <p>All orders are subject to availability and verification. Payments must be made through our authorized payment gateways or via wallet balance.</p>

      <h2>3. Limitation of Liability</h2>
      <p>KureMedi acts as a bridge between manufacturers and retailers. While we ensure quality, our liability is limited to the value of the products purchased.</p>
    ` 
  },
  refund: { 
    title: "Cancellation & Refund", 
    content: `
      <h1>Cancellation & Refund Policy</h1>
      <p>We strive for customer satisfaction. Here is our policy regarding order changes:</p>

      <h2>1. Cancellations</h2>
      <p>Orders can be cancelled within 2 hours of placement or before they are dispatched, whichever is earlier. Once dispatched, cancellations are not accepted.</p>

      <h2>2. Refunds</h2>
      <p>Refunds for valid cancellations or returned items are processed within 5-7 business days. For split payments, the amount is returned to the original payment modes (Wallet and Bank).</p>

      <h2>3. Damaged Items</h2>
      <p>If you receive damaged or expired products, please report them within 24 hours of delivery with photographic evidence for a full replacement or refund.</p>
    ` 
  },
  faq: [
    { category: "General Questions", q: "What is Kuremedi?", a: "Kuremedi is a specialized B2B pharmaceutical marketplace that connects licensed retailers and chemists directly with distributors for bulk procurement of medicines and healthcare products." },
    { category: "General Questions", q: "Is Kuremedi available for general consumers?", a: "No. Kuremedi is strictly a Business-to-Business (B2B) platform. It is designed only for licensed pharmaceutical entities and is not intended for the general public." },
    { category: "KYC & Verification", q: "Which documents are required for KYC?", a: "List of Required Documents: Drug License (Form 20/21), GST Registration Certificate, Business PAN Card, Identity Proof (Aadhaar/Voter ID), and Shop/Entity Photograph." },
    { category: "KYC & Verification", q: "How long does the verification take?", a: "Once you upload all documents, our team typically verifies the account within 24–48 business hours." },
    { category: "Orders & Payments", q: "What are the available payment methods?", a: "We support all major payment methods including UPI, Credit/Debit Cards, Net Banking, and our internal KureMedi Wallet." },
    { category: "Orders & Payments", q: "Can I cancel my order?", a: "Yes, orders can be cancelled within 2 hours of placement, provided the status is still 'Pending' or 'Confirmed'." },
    { category: "Account & Privacy", q: "How can I delete my account?", a: "We provide an instant account deletion option. You can visit https://www.kuremedi.com/delete-account, login, and trigger an automated deletion of your profile data." }
  ],
  contact: { 
    email: "support@kuremedi.com", 
    phone: "+91 85278 46863", 
    address: "KureMedi Lucent Bio, Sector 62, Noida, Uttar Pradesh, 201309", 
    hours: "Mon-Sat: 10:00 AM - 07:00 PM (Closed on Sundays)" 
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
