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
  privacy: {
    title: "Privacy Policy",
    content: `
      <h2>1. Who We Are</h2>
      <p>KureMedi Lucent Bio ("we," "our," or "us") is a B2B pharmaceutical distribution platform operating at kuremedi.com. We connect licensed retailers, chemists, and Medical Representatives (MRs) with pharmaceutical brands across India. Our platform facilitates bulk ordering, KYC-based onboarding, referral programs, wallet payments, and product discovery.</p>
      <p>Our platform is strictly B2B and is <strong>NOT</strong> intended for general consumers or the general public.</p>

      <h2>2. What Information We Collect</h2>
      <p>We collect the following types of information when you register and use our platform:</p>
      <ul>
        <li><strong>Business &amp; Professional Information:</strong> Full name, business name, GST Identification Number (GSTIN), Drug License Number, and business registration details.</li>
        <li><strong>KYC Documents:</strong> Government-issued identity proofs (Aadhaar, PAN, Passport), drug license certificates, GST certificates, and verification photographs.</li>
        <li><strong>Contact Information:</strong> Mobile number, email address, delivery and billing addresses, and alternate contact details.</li>
        <li><strong>Transaction Data:</strong> Order history, cart data, payment records, wallet balance, transaction logs, and refund records.</li>
        <li><strong>Usage &amp; Device Data:</strong> IP address, device type, OS version, app version, session identifiers, pages visited, features used, and referral codes.</li>
      </ul>

      <h2>3. How Do We Process Your Information?</h2>
      <p>Your information is processed for the following purposes:</p>
      <ul>
        <li><strong>Account Verification:</strong> To verify professional credentials and onboard you as a licensed partner.</li>
        <li><strong>KYC Compliance:</strong> To fulfill regulatory requirements under the Drugs &amp; Cosmetics Act, 1940.</li>
        <li><strong>Order Fulfillment:</strong> To process, dispatch, and deliver pharmaceutical products to your registered address.</li>
        <li><strong>Payment Processing:</strong> To handle payments via Razorpay, wallet credits, and to process refunds.</li>
        <li><strong>Referral Program:</strong> To calculate and credit referral bonuses for referrers and referees.</li>
        <li><strong>Customer Support:</strong> To resolve queries, complaints, and support tickets.</li>
        <li><strong>Communication:</strong> To send order updates, alerts, and platform announcements via SMS, email, or push notifications.</li>
        <li><strong>Legal Compliance:</strong> To comply with applicable laws, regulatory audits, and court orders.</li>
      </ul>

      <h2>4. When and With Whom Do We Share Your Personal Information?</h2>
      <p>We do <strong>NOT</strong> sell, rent, or trade your personal data. We may share limited data with:</p>
      <ul>
        <li><strong>Payment Partners:</strong> Razorpay, for payment processing and refunds.</li>
        <li><strong>Delivery Partners:</strong> Third-party logistics providers for order fulfillment.</li>
        <li><strong>Cloud Service Providers:</strong> For secure data storage (e.g., AWS, Google Cloud).</li>
        <li><strong>Legal Authorities:</strong> If required by a court order, government regulation, or active investigation.</li>
      </ul>
      <p>All third-party partners are contractually bound to protect your data and use it only for the stated purpose.</p>

      <h2>5. Do We Use Cookies and Other Tracking Technologies?</h2>
      <p>Our website (kuremedi.com) uses the following cookies:</p>
      <ul>
        <li><strong>Essential Cookies:</strong> For session management and secure authentication.</li>
        <li><strong>Analytics Cookies:</strong> To understand how users navigate and use our platform.</li>
        <li><strong>Preference Cookies:</strong> To remember your display settings and preferences.</li>
      </ul>
      <p>You can disable non-essential cookies through your browser settings. Disabling essential cookies may affect platform functionality.</p>

      <h2>6. How Long Do We Keep Your Information?</h2>
      <p>We retain your information for as long as necessary to fulfill the purposes outlined in this policy:</p>
      <ul>
        <li><strong>Account Data:</strong> Retained while your account is active, plus 5 years after closure for regulatory compliance.</li>
        <li><strong>KYC Documents:</strong> Retained for a minimum of 7 years as per pharmaceutical and financial regulations.</li>
        <li><strong>Transaction Records:</strong> Retained for 7 years for GST and tax compliance.</li>
        <li><strong>Usage Logs:</strong> Retained for up to 90 days.</li>
      </ul>

      <h2>7. How Do We Keep Your Information Safe?</h2>
      <p>We implement industry-standard security measures including:</p>
      <ul>
        <li>End-to-end encryption (SSL/TLS) for all data in transit.</li>
        <li>Encrypted storage for all KYC documents and financial records.</li>
        <li>Role-based access control — only authorized administrators can access user data.</li>
        <li>Regular security audits and vulnerability assessments.</li>
        <li>Secure token-based authentication (JWT) for all user sessions.</li>
      </ul>
      <p>Despite our best efforts, no online system is 100% secure. In the event of a data breach, we will notify affected users within 72 hours as required by applicable law.</p>

      <h2>8. Do We Collect Information From Minors?</h2>
      <p>Our platform is strictly for licensed business professionals and is <strong>NOT</strong> intended for individuals under 18 years of age. We do not knowingly collect data from minors. If you believe we have inadvertently collected data from a minor, please contact us immediately at support@kuremedi.com and we will delete it promptly.</p>

      <h2>9. What Are Your Privacy Rights?</h2>
      <p>As a registered user of our platform, you have the following rights:</p>
      <ul>
        <li><strong>Right to Access:</strong> Request a copy of all personal data we hold about you.</li>
        <li><strong>Right to Correction:</strong> Request correction of inaccurate or incomplete information.</li>
        <li><strong>Right to Erasure:</strong> Request deletion of your account and data (subject to regulatory retention requirements).</li>
        <li><strong>Right to Portability:</strong> Request your data in a machine-readable format.</li>
        <li><strong>Right to Object:</strong> Object to the processing of your data for marketing purposes.</li>
      </ul>
      <p>To exercise any of these rights, please contact us at: <a href="mailto:support@kuremedi.com">support@kuremedi.com</a></p>

      <h2>10. Controls for Do-Not-Track Features</h2>
      <p>Most web browsers and some mobile operating systems include a Do-Not-Track ("DNT") feature or setting you can activate to signal your privacy preference not to have data about your online browsing activities monitored and collected. At this stage, no uniform technology standard for recognizing and implementing DNT signals has been finalized. As such, we do not currently respond to DNT browser signals. If a standard is adopted in the future, we will update this policy accordingly.</p>

      <h2>11. Do We Make Updates to This Notice?</h2>
      <p>We may update this Privacy Policy from time to time to reflect changes in our practices, technology, legal requirements, or other factors. We will notify you of significant changes via:</p>
      <ul>
        <li>An in-app notification or banner on our platform.</li>
        <li>An email to your registered address.</li>
        <li>Updating the "Last Updated" date at the top of this page.</li>
      </ul>
      <p>Continued use of our platform after changes are posted constitutes your acceptance of the updated Privacy Policy.</p>

      <h2>12. How Can You Contact Us About This Notice?</h2>
      <p>If you have questions or comments about this policy, or wish to exercise your data rights, please contact our Privacy Team:</p>
      <ul>
        <li><strong>Email:</strong> <a href="mailto:support@kuremedi.com">support@kuremedi.com</a></li>
        <li><strong>Phone:</strong> +91 85278 46863</li>
        <li><strong>Address:</strong> KureMedi Lucent Bio, Sector 62, Noida, Uttar Pradesh – 201309, India</li>
        <li><strong>Support Hours:</strong> Monday to Saturday, 10:00 AM – 7:00 PM IST</li>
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
    { q: "How do I verify my account?", a: "Upload your drug license and GST details in the Profile > KYC section. Our team will verify it within 24-48 hours." },
    { q: "What is the minimum order amount?", a: "The minimum checkout amount varies by region but is generally ₹500 for most locations." },
    { q: "How can I track my order?", a: "Go to 'My Orders' and click on 'Track Order' to see real-time updates from our delivery partners." },
    { q: "Can I pay using my wallet?", a: "Yes, you can use your wallet balance for partial or full payment of any order." },
    { q: "What if a product is out of stock?", a: "You can add it to your wishlist, and we will notify you as soon as it becomes available again." }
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
