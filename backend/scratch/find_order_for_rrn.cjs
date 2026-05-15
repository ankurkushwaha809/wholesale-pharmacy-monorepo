const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function findOrderForRRN() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: 'kuremedi' });
        
        const paymentId = 'pay_Soy3lmq1d3MaJE';
        console.log(`--- SEARCHING FOR PAYMENT ID: ${paymentId} ---`);

        const order = await Order.findOne({
            $or: [
                { razorpayPaymentId: paymentId },
                { razorpayOrderId: 'order_Soy3HqV87oIrKF' },
                { 'paymentTimeline.reference': paymentId }
            ]
        }).lean();

        if (order) {
            console.log(`🎯 ORDER FOUND!`);
            console.log(`Order ID: ${order._id}`);
            console.log(`Status: ${order.status}`);
            order.items.forEach(i => {
                console.log(` - ${i.productName} (₹${i.price}) | Cancelled: ${i.isCancelled}`);
            });
        } else {
            console.log('Order not found in DB. Searching all orders for payment ID string...');
            const all = await Order.find({}).lean();
            for (const o of all) {
                if (JSON.stringify(o).includes(paymentId)) {
                    console.log(`MATCH FOUND IN STRING SEARCH: ${o._id}`);
                }
            }
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

findOrderForRRN();
