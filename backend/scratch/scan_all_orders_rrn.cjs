const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function scanForRRN() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        // Find any order that has something that looks like an RRN
        const sampleOrders = await Order.find({
            $or: [
                { bankRRN: { $exists: true, $ne: null, $ne: '' } },
                { razorpayRRN: { $exists: true, $ne: null, $ne: '' } },
                { rrn: { $exists: true, $ne: null, $ne: '' } }
            ]
        }).limit(5).lean();

        console.log(`--- FOUND ${sampleOrders.length} ORDERS WITH RRN ---`);
        sampleOrders.forEach(o => {
            console.log(`Order: ${o._id} | bankRRN: ${o.bankRRN} | razorpayRRN: ${o.razorpayRRN}`);
        });

        // Scan for keys containing 'rrn' in ANY order
        const allKeysOrder = await Order.findOne({}).lean();
        if (allKeysOrder) {
            const rrnKeys = Object.keys(allKeysOrder).filter(k => k.toLowerCase().includes('rrn'));
            console.log('\nKeys containing RRN in Order model:', rrnKeys);
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

scanForRRN();
