const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function checkRefunds() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const orderId = '6a057ec7b55340ce1b3c3633';
        const order = await Order.findById(orderId).lean();

        if (!order) return console.log('Order not found');

        console.log('--- GATEWAY REFUNDS DATA ---');
        console.log('Main Refund ID:', order.razorpayRefundId);
        console.log('Razorpay Data Refunds:', JSON.stringify(order.razorpayData?.refunds || [], null, 2));
        
        // Some systems store in a separate array
        console.log('Order Refunds Array:', JSON.stringify(order.refunds || [], null, 2));

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

checkRefunds();
