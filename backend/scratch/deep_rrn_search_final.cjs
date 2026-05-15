const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function deepRRNSearch() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const rrn = '613386920462';
        
        // Search in all fields recursively
        const orders = await Order.find({}).lean();
        console.log(`--- DEEP SCANNING FOR RRN: ${rrn} ---`);

        for (const o of orders) {
            const scanObject = (obj, path = '') => {
                for (let key in obj) {
                    const currentPath = path ? `${path}.${key}` : key;
                    if (String(obj[key]).includes(rrn)) {
                        console.log(`🎯 FOUND MATCH!`);
                        console.log(`Order ID: ${o._id}`);
                        console.log(`Field Path: ${currentPath}`);
                        console.log(`Value: ${obj[key]}`);
                        return true;
                    } else if (typeof obj[key] === 'object' && obj[key] !== null) {
                        if (scanObject(obj[key], currentPath)) return true;
                    }
                }
                return false;
            };

            if (scanObject(o)) {
                console.log('Items in this order:');
                o.items.forEach(i => console.log(` - ${i.productName} (Cancelled: ${i.isCancelled})`));
            }
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

deepRRNSearch();
