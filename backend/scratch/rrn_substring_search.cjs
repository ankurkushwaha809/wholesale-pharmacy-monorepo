const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function rrnSubstringSearch() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const partialRRN = '0462';
        
        console.log(`--- SCANNING FOR PARTIAL RRN: ${partialRRN} ---`);
        const allOrders = await Order.find({}).lean();
        
        for (const o of allOrders) {
            const str = JSON.stringify(o);
            if (str.includes(partialRRN)) {
                console.log(`Potential Match in Order: ${o._id}`);
                console.log(`Full String Context: ...${str.substring(str.indexOf(partialRRN) - 10, str.indexOf(partialRRN) + 15)}...`);
            }
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

rrnSubstringSearch();
