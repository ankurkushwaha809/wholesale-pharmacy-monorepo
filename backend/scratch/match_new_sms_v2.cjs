const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function findAmount() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: 'kuremedi' });
        
        const amount = 1.03;
        console.log(`Searching for amount: ${amount}`);

        const orders = await Order.find({
            $or: [
                { payableAmount: amount },
                { razorpayAmount: amount },
                { 'items.price': amount },
                { 'items.refundAmount': amount }
            ]
        }).lean();

        if (orders.length > 0) {
            console.log(`🎯 ${orders.length} MATCHES FOUND!`);
            orders.forEach(o => {
                console.log(`--- Order ID: ${o._id} ---`);
                console.log(`Order #ID: ${o.orderId}`);
                console.log(`Status: ${o.status}`);
                console.log(`Payment ID: ${o.razorpayPaymentId}`);
                console.log(`Payable: ${o.payableAmount} | RP Amount: ${o.razorpayAmount}`);
            });
        } else {
            console.log('No matches for 1.03.');
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

findAmount();
