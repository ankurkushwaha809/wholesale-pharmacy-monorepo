const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;
const WebhookEvent = require('../models/WebhookEvent').default;

async function findPartialRRN() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const partial = '1468164'; // Last digits of the SMS RRN
        console.log(`--- SCANNING FOR PARTIAL RRN: ${partial} ---`);

        // Scan Webhooks raw data
        const webhooks = await WebhookEvent.find({}).lean();
        for (const wh of webhooks) {
            const str = JSON.stringify(wh);
            if (str.includes(partial)) {
                console.log(`🎯 MATCH FOUND IN WEBHOOK! ID: ${wh._id}`);
                console.log(JSON.stringify(wh, null, 2));
            }
        }

        // Scan Orders
        const orders = await Order.find({}).lean();
        for (const o of orders) {
            const str = JSON.stringify(o);
            if (str.includes(partial)) {
                console.log(`🎯 MATCH FOUND IN ORDER! ID: ${o._id}`);
            }
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

findPartialRRN();
