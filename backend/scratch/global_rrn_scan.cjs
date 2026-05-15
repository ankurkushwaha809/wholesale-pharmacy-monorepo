const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function globalRRNScan() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        // Find any string in ANY order that looks like a 12-digit RRN
        const rrnRegex = /^[0-9]{12}$/;
        const orders = await Order.find({}).lean();
        
        console.log('--- SCANNING ALL ORDERS FOR 12-DIGIT NUMBERS ---');
        let foundCount = 0;

        orders.forEach(o => {
            const scanObject = (obj) => {
                for (let key in obj) {
                    if (typeof obj[key] === 'string' && rrnRegex.test(obj[key])) {
                        console.log(`Found RRN-like string: ${obj[key]} in Order ${o._id} at field: ${key}`);
                        foundCount++;
                    } else if (typeof obj[key] === 'object' && obj[key] !== null) {
                        scanObject(obj[key]);
                    }
                }
            };
            scanObject(o);
        });

        console.log(`Scan complete. Found ${foundCount} potential RRNs.`);

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

globalRRNScan();
