const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function checkTimeline() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const orderId = '6a057ec7b55340ce1b3c3633';
        const order = await Order.findById(orderId).lean();

        console.log('--- PAYMENT TIMELINE SCAN ---');
        
        if (order.paymentTimeline && order.paymentTimeline.length > 0) {
            order.paymentTimeline.forEach((t, i) => {
                console.log(`[Event ${i+1}] ${t.event} | Ref: ${t.reference} | Msg: ${t.message}`);
            });
        } else {
            console.log('Timeline is empty');
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

checkTimeline();
