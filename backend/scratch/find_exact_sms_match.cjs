const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;
const { syncRazorpayRefundTracking } = require('../utils/razorpayRefundTracking');

async function findExactSMSMatch() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const targetRRN = '613386920462';
        const targetAmt = 1.03;

        console.log(`--- SEARCHING FOR EXACT RRN MATCH: ${targetRRN} ---`);

        // First, check if any order ALREADY has this RRN
        const existingMatch = await Order.findOne({
            $or: [
                { bankRRN: targetRRN },
                { razorpayRRN: targetRRN },
                { 'items.bankRRN': targetRRN }
            ]
        }).lean();

        if (existingMatch) {
            console.log(`🎯 FOUND IT!`);
            console.log(`Order ID: ${existingMatch._id}`);
            existingMatch.items.forEach(i => {
                if (i.bankRRN === targetRRN || i.isCancelled) {
                    console.log(`Product: ${i.productName} | Price: ₹${i.lineTotal}`);
                }
            });
            return;
        }

        console.log('RRN not found in DB yet. Syncing recent orders for this user...');
        const userId = '69ee0a980d2a2da300db5f19';
        const orders = await Order.find({ user: userId }).sort({ createdAt: -1 }).limit(20);

        for (const o of orders) {
            if (o.razorpayRefundId || o.refundId) {
                await syncRazorpayRefundTracking(o, { force: true }).catch(() => null);
                if (o.bankRRN === targetRRN || o.items.some(i => i.bankRRN === targetRRN)) {
                    console.log(`🎯🎯 MATCH FOUND AFTER SYNC! 🎯🎯`);
                    console.log(`Order ID: ${o._id}`);
                    o.items.filter(i => i.isCancelled).forEach(i => {
                        console.log(`PRODUCT: ${i.productName} | Price: ₹${i.lineTotal}`);
                    });
                    return;
                }
            }
        }

        console.log('\nNo match found even after syncing 20 orders. Checking for amounts near ₹1.03...');
        const nearAmt = await Order.find({
            'items.lineTotal': { $gte: 1.00, $lte: 1.05 }
        }).sort({ createdAt: -1 }).limit(10).lean();
        
        nearAmt.forEach(o => {
            console.log(`Order ID: ${o._id} | Created: ${o.createdAt}`);
            o.items.filter(i => Math.abs(i.lineTotal - 1.03) <= 0.05).forEach(i => {
                console.log(` - Product: ${i.productName} | Price: ₹${i.lineTotal}`);
            });
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

findExactSMSMatch();
