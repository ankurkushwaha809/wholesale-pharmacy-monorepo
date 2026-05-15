const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;
const { syncRazorpayRefundTracking } = require('../utils/razorpayRefundTracking');

async function forceSyncAll() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const orders = await Order.find({
            $or: [
                { razorpayRefundId: { $exists: true, $ne: null, $ne: '' } },
                { refundId: { $exists: true, $ne: null, $ne: '' } }
            ]
        }).lean();

        console.log(`--- FORCE SYNCING ${orders.length} ORDERS ---`);

        const targetRRN = '613386920462';

        for (const orderDoc of orders) {
            const order = await Order.findById(orderDoc._id);
            if (!order) continue;

            await syncRazorpayRefundTracking(order, { force: true }).catch(() => null);
            
            if (order.bankRRN === targetRRN || order.razorpayRRN === targetRRN) {
                console.log(`\n🎯🎯 MATCH FOUND! 🎯🎯`);
                console.log(`Order ID: ${order._id}`);
                order.items.filter(i => i.isCancelled).forEach(i => {
                    console.log(`PRODUCT: ${i.productName} | Price: ₹${i.lineTotal}`);
                });
                return;
            }
        }

        console.log('\nScan complete. No direct match for RRN found after force-sync.');

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

forceSyncAll();
