const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function findRRN() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: 'kuremedi' });
        
        const rrn = '613386920462';
        console.log(`Searching for RRN: ${rrn}`);

        const o = await Order.findOne({
            $or: [
                { bankRRN: rrn },
                { paymentRRN: rrn },
                { razorpayRRN: rrn },
                { 'items.bankRRN': rrn },
                { 'items.paymentRRN': rrn }
            ]
        });

        if (o) {
            console.log('🎯 MATCH FOUND!');
            console.log(`Order ID: ${o._id}`);
            console.log(`Order #ID: ${o.orderId}`);
            console.log(`Status: ${o.status}`);
        } else {
            console.log('No direct RRN match. Searching by amount 1.03...');
            const orders = await Order.find({
                $or: [
                    { payableAmount: 1.03 },
                    { razorpayAmount: 1.03 },
                    { 'items.price': 1.03 },
                    { 'items.refundAmount': 1.03 }
                ]
            });
            orders.forEach(o => {
                console.log(`Potential: ${o._id} | Status: ${o.status} | PayMethod: ${o.paymentMethod}`);
            });
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

findRRN();
