const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function regexSearch() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const rrn = '613386920462';
        
        console.log(`--- REGEX SEARCHING FOR RRN: ${rrn} ---`);
        // Search in the whole document string
        const orders = await Order.find({
            $or: [
                { bankRRN: rrn },
                { razorpayRRN: rrn },
                { razorpayRefundId: rrn },
                { refundId: rrn }
            ]
        }).lean();

        if (orders.length > 0) {
            orders.forEach(o => console.log(`Match Found! Order ID: ${o._id}`));
        } else {
            console.log('No direct field match. Trying fuzzy item search again...');
            const fuzzy = await Order.find({
                'items.lineTotal': { $gte: 1.00, $lte: 1.05 }
            }).limit(5).lean();
            
            fuzzy.forEach(o => {
                console.log(`Order ${o._id} has items near ₹1.03:`);
                o.items.filter(i => Math.abs(i.lineTotal - 1.03) <= 0.05).forEach(i => {
                    console.log(` - ${i.productName}: ₹${i.lineTotal}`);
                });
            });
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

regexSearch();
