
import express from "express";
import Razorpay from "razorpay";
import { protect } from "../middleware/protect.js";
import { authorizeRoles } from "../middleware/authorize.js";
import { getValidatedRazorpayConfig } from "../utils/razorpayConfig.js";

const router = express.Router();

/**
 * GET /api/payment-insights/summary
 * Fetch balance, pending settlements, and last settlement
 */
router.get("/summary", protect, authorizeRoles("admin"), async (req, res) => {
    try {
        const { keyId, keySecret } = getValidatedRazorpayConfig();
        const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });

        let balance = "0.00";
        try {
            // First attempt: Standard balance API
            const balanceData = await rzp.balance.all();
            if (balanceData.items && balanceData.items.length > 0) {
                balance = balanceData.items[0].balance / 100;
            } else {
                // Second attempt: Get balance from the latest transaction
                const transactions = await rzp.transactions.all({ count: 1 });
                if (transactions.items && transactions.items.length > 0) {
                    balance = transactions.items[0].balance / 100;
                } else {
                    balance = 0; 
                }
            }
        } catch (e) {
            try {
                const transactions = await rzp.transactions.all({ count: 1 });
                if (transactions.items && transactions.items.length > 0) {
                    balance = transactions.items[0].balance / 100;
                }
            } catch (innerError) {
                balance = "0.00";
            }
        }

        const settlements = await rzp.settlements.all({ count: 5 });
        const payments = await rzp.payments.all({ count: 10 });
        const refunds = await rzp.refunds.all({ count: 10 });
        const paymentLinks = await rzp.paymentLink.all({ count: 10 });

        res.json({
            success: true,
            data: {
                balance,
                lastSettlement: settlements.items?.[0] || null,
                recentSettlements: settlements.items || [],
                recentPayments: payments.items || [],
                recentRefunds: refunds.items || [],
                recentPaymentLinks: paymentLinks.items || [],
                currency: "INR"
            }
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

router.get("/stats", protect, authorizeRoles("admin"), async (req, res) => {
    try {
        const { keyId, keySecret } = getValidatedRazorpayConfig();
        const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });

        const sevenDaysAgo = Math.floor((Date.now() - 7 * 24 * 60 * 60 * 1000) / 1000);
        const payments = await rzp.payments.all({ from: sevenDaysAgo, count: 100 });

        // Initialize last 7 days with 0
        const dailyStats = {};
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const dateStr = d.toLocaleDateString("en-IN");
            dailyStats[dateStr] = { date: dateStr, amount: 0, count: 0 };
        }

        payments.items.forEach(p => {
            const date = new Date(p.created_at * 1000).toLocaleDateString("en-IN");
            if (dailyStats[date] && p.status === "captured") {
                dailyStats[date].amount += p.amount / 100;
                dailyStats[date].count += 1;
            }
        });

        const statsArray = Object.values(dailyStats).sort((a, b) => {
            const [da, ma, ya] = a.date.split('/');
            const [db, mb, yb] = b.date.split('/');
            return new Date(ya, ma-1, da) - new Date(yb, mb-1, db);
        });

        res.json({ success: true, data: statsArray });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

/**
 * GET /api/payment-insights/payments
 * Fetch a larger list of payments
 */
router.get("/payments", protect, authorizeRoles("admin"), async (req, res) => {
    try {
        const { keyId, keySecret } = getValidatedRazorpayConfig();
        const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });

        const count = req.query.count || 50;
        const payments = await rzp.payments.all({ count });

        res.json({
            success: true,
            data: payments.items || []
        });
    } catch (error) {
        console.error("Error fetching all payments:", error);
        res.status(500).json({ success: false, message: "Could not fetch payments" });
    }
});

module.exports = router;
