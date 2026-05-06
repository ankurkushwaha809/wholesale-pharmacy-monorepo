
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

        // 1. Fetch Balance (Note: Razorpay API for balance might vary by account type)
        // We use a fallback if the balance API is not enabled for the specific key
        let balance = 0;
        try {
            const balanceData = await rzp.balance.all();
            balance = balanceData.items?.[0]?.balance || 0;
        } catch (e) {
            console.warn("Balance API not accessible, likely insufficient permissions on API key");
            balance = "N/A"; 
        }

        // 2. Fetch Settlements (Last 5)
        const settlements = await rzp.settlements.all({ count: 5 });

        // 3. Fetch Recent Payments (Last 10)
        const payments = await rzp.payments.all({ count: 10 });

        res.json({
            success: true,
            data: {
                balance: balance !== "N/A" ? balance / 100 : "N/A", // Convert paise to INR
                lastSettlement: settlements.items?.[0] || null,
                recentSettlements: settlements.items || [],
                recentPayments: payments.items || [],
                currency: "INR"
            }
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

/**
 * GET /api/payment-insights/stats
 * Fetch analytics for the last 7 days
 */
router.get("/stats", protect, authorizeRoles("admin"), async (req, res) => {
    try {
        const { keyId, keySecret } = getValidatedRazorpayConfig();
        const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });

        const sevenDaysAgo = Math.floor((Date.now() - 7 * 24 * 60 * 60 * 1000) / 1000);
        
        // Fetch payments for the last 7 days
        const payments = await rzp.payments.all({
            from: sevenDaysAgo,
            count: 100 // Adjust based on volume
        });

        // Simple aggregation logic
        const dailyStats = {};
        payments.items.forEach(p => {
            const date = new Date(p.created_at * 1000).toLocaleDateString("en-IN");
            if (!dailyStats[date]) {
                dailyStats[date] = { date, amount: 0, count: 0, failed: 0 };
            }
            if (p.status === "captured") {
                dailyStats[date].amount += p.amount / 100;
                dailyStats[date].count += 1;
            } else if (p.status === "failed") {
                dailyStats[date].failed += 1;
            }
        });

        const statsArray = Object.values(dailyStats).reverse();

        res.json({
            success: true,
            data: statsArray
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

export default router;
