const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;
const { syncRazorpayRefundTracking } = require('../utils/razorpayRefundTracking');

async function bulkRecoverRRN() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        // Find all orders that have a refund ID but no bank RRN saved yet
        const orders = await Order.find({
            $or: [
                { razorpayRefundId: { $exists: true, $ne: null, $ne: '' } },
                { refundId: { $exists: true, $ne: null, $ne: '' } }
            ],
            bankRRN: { $in: [null, ''] }
        }).lean();

        console.log(`--- FOUND ${orders.length} ORDERS TO RECOVER RRN FOR ---`);

        let recoveredCount = 0;
        let failedCount = 0;

        for (const orderDoc of orders) {
            try {
                // We need to pass a Mongoose model instance to syncRazorpayRefundTracking
                const order = await Order.findById(orderDoc._id);
                if (!order) continue;

                console.log(`Syncing Order ${order._id} (Refund: ${order.razorpayRefundId || order.refundId})...`);
                
                const result = await syncRazorpayRefundTracking(order, { force: true });
                
                if (order.bankRRN) {
                    console.log(`✅ Recovered RRN: ${order.bankRRN}`);
                    recoveredCount++;
                } else {
                    console.log(`⏳ RRN not yet available in Razorpay for this refund.`);
                }
            } catch (err) {
                console.error(`❌ Failed to sync order ${orderDoc._id}:`, err.message);
                failedCount++;
            }
        }

        console.log(`\n--- RECOVERY SUMMARY ---`);
        console.log(`Successfully Recovered: ${recoveredCount}`);
        console.log(`Still Awaiting Bank: ${orders.length - recoveredCount - failedCount}`);
        console.log(`Errors: ${failedCount}`);

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

bulkRecoverRRN();
