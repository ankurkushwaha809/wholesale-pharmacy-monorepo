const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;
const WebhookEvent = require('../models/WebhookEvent').default;

async function deepScan() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const orderId = '6a057ec7b55340ce1b3c3633';
        const order = await Order.findById(orderId).lean();

        console.log('--- ORDER DATA ---');
        console.log('Razorpay Payment ID:', order.razorpayPaymentId);
        console.log('Razorpay Refund ID:', order.razorpayRefundId);

        // Search for any webhook that might have the RRN
        const events = await WebhookEvent.find({
            $or: [
                { 'body.payload.payment.entity.id': order.razorpayPaymentId },
                { 'body.payload.refund.entity.id': order.razorpayRefundId },
                { 'body.payload.refund.entity.payment_id': order.razorpayPaymentId }
            ]
        }).sort({ createdAt: -1 }).lean();

        console.log(`\n--- FOUND ${events.length} WEBHOOK EVENTS ---`);
        
        events.forEach(ev => {
            const refund = ev.body?.payload?.refund?.entity;
            const payment = ev.body?.payload?.payment?.entity;
            
            if (refund?.acquirer_data?.rrn) {
                console.log(`[REFUND EVENT] Found RRN: ${refund.acquirer_data.rrn} for Refund ${refund.id}`);
            }
            if (payment?.bank) {
                console.log(`[PAYMENT EVENT] Found Bank Ref: ${payment.bank} for Payment ${payment.id}`);
            }
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

deepScan();
