const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function checkUserOrders() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const userId = '69ee0a980d2a2da300db5f19';
        const orders = await Order.find({ user: userId }).sort({ createdAt: -1 }).lean();

        console.log(`--- ORDERS FOR USER ${userId} ---`);
        for (const o of orders) {
            console.log(`\nOrder ID: ${o._id} | Status: ${o.status} | Created: ${o.createdAt}`);
            o.items.forEach(i => {
                console.log(` - Product: ${i.productName} | Total: ₹${i.lineTotal} | Cancelled: ${i.isCancelled}`);
            });
            console.log(`Razorpay Payment ID: ${o.razorpayPaymentId}`);
            console.log(`Razorpay Refund ID: ${o.razorpayRefundId}`);
            console.log(`Bank RRN: ${o.bankRRN}`);
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

checkUserOrders();
