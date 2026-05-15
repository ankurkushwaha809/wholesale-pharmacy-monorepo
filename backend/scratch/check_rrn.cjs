const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function checkRRN() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const orderId = '6a057ec7b55340ce1b3c3633';
        const order = await Order.findById(orderId).lean();

        if (!order) return console.log('Order not found');

        console.log('--- RRN DEBUG DATA ---');
        console.log('bankRRN:', order.bankRRN);
        console.log('razorpayRRN:', order.razorpayRRN);
        console.log('razorpayRefund object:', JSON.stringify(order.razorpayRefund || {}, null, 2));
        
        // Check acquirer_data
        if (order.razorpayRefund?.acquirer_data) {
            console.log('Acquirer Data RRN:', order.razorpayRefund.acquirer_data.rrn);
            console.log('Acquirer Data ARN:', order.razorpayRefund.acquirer_data.arn);
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

checkRRN();
