const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function findOrderByPayment() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const paymentId = 'pay_Sp8zx7b94VnV9i';
        console.log(`--- SEARCHING FOR PAYMENT ID: ${paymentId} ---`);

        const order = await Order.findOne({
            $or: [
                { razorpayPaymentId: paymentId },
                { 'paymentTimeline.reference': paymentId }
            ]
        }).lean();

        if (order) {
            console.log(`🎯 MATCH FOUND!`);
            console.log(`Order ID: ${order._id}`);
            console.log(`Status: ${order.status}`);
            order.items.forEach(i => {
                console.log(` - Product: ${i.productName} | Total: ₹${i.lineTotal} | Cancelled: ${i.isCancelled}`);
            });
        } else {
            console.log('Payment ID not found in our Orders collection.');
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

findOrderByPayment();
