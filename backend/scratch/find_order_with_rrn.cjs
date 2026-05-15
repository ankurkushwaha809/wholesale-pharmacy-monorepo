const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function findOrderWithRRN() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        // Find orders with refundGatewayStatus 'processed' or 'credited'
        const orders = await Order.find({
            $or: [
                { refundGatewayStatus: 'processed' },
                { refundCreditStatus: 'credited' },
                { refundStatus: 'completed' }
            ]
        }).limit(20).lean();

        console.log(`--- SCANNING ${orders.length} LIKELY CANDIDATES ---`);

        for (const o of orders) {
            // Check for any 12 digit number in the whole order object
            const rrnRegex = /^[0-9]{12}$/;
            const findRRN = (obj) => {
                for (let key in obj) {
                    if (typeof obj[key] === 'string' && rrnRegex.test(obj[key]) && !key.toLowerCase().includes('awb')) {
                        return { key, val: obj[key] };
                    } else if (typeof obj[key] === 'object' && obj[key] !== null) {
                        const found = findRRN(obj[key]);
                        if (found) return found;
                    }
                }
                return null;
            };

            const rrn = findRRN(o);
            if (rrn) {
                console.log(`FOUND! Order ID: ${o._id} | Field: ${rrn.key} | RRN: ${rrn.val}`);
                return;
            }
        }

        console.log('No RRN found in likely candidates. Searching for ANY online order...');
        const anyOnline = await Order.find({ paymentMethod: 'ONLINE', paymentStatus: 'refunded' }).limit(10).lean();
        console.log(`Found ${anyOnline.length} refunded online orders to inspect.`);
        anyOnline.forEach(o => {
             console.log(`Candidate: ${o._id} | Status: ${o.refundStatus} | RefundID: ${o.razorpayRefundId}`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

findOrderWithRRN();
