const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;
const Wallet = require('../model/Wallet').default;
const Recharge = require('../model/Recharge').default;
const WebhookEvent = require('../models/WebhookEvent').default;

async function scanEverythingDeep() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const targetRRN = '650001468164';
        console.log(`--- STARTING DEEP GLOBAL SCAN FOR RRN: ${targetRRN} ---`);

        // 1. Scan Orders
        const orders = await Order.find({
            $or: [
                { bankRRN: targetRRN },
                { razorpayRRN: targetRRN },
                { 'items.bankRRN': targetRRN },
                { razorpayRefundId: targetRRN },
                { 'paymentTimeline.reference': targetRRN }
            ]
        }).lean();
        orders.forEach(o => console.log(`[ORDER MATCH] ID: ${o._id}`));

        // 2. Scan Wallets
        const wallets = await Wallet.find({
            $or: [
                { 'transactions.reference': targetRRN },
                { 'transactions.description': { $regex: targetRRN } }
            ]
        }).lean();
        wallets.forEach(w => console.log(`[WALLET MATCH] User: ${w.user}`));

        // 3. Scan Recharges
        const recharges = await Recharge.find({
            $or: [
                { razorpayPaymentId: targetRRN },
                { razorpayOrderId: targetRRN }
            ]
        }).lean();
        recharges.forEach(r => console.log(`[RECHARGE MATCH] ID: ${r._id}`));

        // 4. Scan Webhooks
        const events = await WebhookEvent.find({}).lean();
        for (const e of events) {
            if (JSON.stringify(e).includes(targetRRN)) {
                console.log(`[WEBHOOK MATCH] ID: ${e._id}`);
            }
        }

        console.log('--- SCAN COMPLETE ---');

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

scanEverythingDeep();
