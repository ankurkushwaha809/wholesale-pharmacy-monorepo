const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function scanOrder() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const orderId = '6a057ec7b55340ce1b3c3633';
        const order = await Order.findById(orderId).lean();

        if (!order) return console.log('Order not found');

        console.log('--- ALL ORDER KEYS ---');
        console.log(Object.keys(order).join(', '));
        
        console.log('\n--- POTENTIAL RRN FIELDS ---');
        console.log('bankRRN:', order.bankRRN);
        console.log('razorpayRRN:', order.razorpayRRN);
        console.log('razorpayRefundId:', order.razorpayRefundId);
        console.log('razorpayData Keys:', order.razorpayData ? Object.keys(order.razorpayData) : 'null');
        
        if (order.razorpayData?.refunds) {
            console.log('First Refund Data:', JSON.stringify(order.razorpayData.refunds[0], null, 2));
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

scanOrder();
