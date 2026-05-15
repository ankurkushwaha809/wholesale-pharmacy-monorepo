const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function scanEverything() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const rrn1 = '613386920462';
        const rrn2 = '650001468164';
        const amt1 = 1.03;
        const amt2 = 3.40;

        console.log(`--- SCANNING FOR RRN: ${rrn2} ---`);
        const allOrders = await Order.find({}).lean();
        
        for (const o of allOrders) {
            const str = JSON.stringify(o);
            if (str.includes(rrn2)) {
                console.log(`🎯 FOUND RRN ${rrn2} in Order ${o._id}`);
            }
            
            o.items.forEach(i => {
                if (Math.abs(i.lineTotal - amt2) <= 0.05 || Math.abs(i.price - amt2) <= 0.05) {
                    console.log(`Found Item with price near ₹3.40: ${i.productName} in Order ${o._id} (Price: ₹${i.price})`);
                }
            });
            
            if (Math.abs(o.totalAmount - amt2) <= 0.05 || Math.abs(o.payableAmount - amt2) <= 0.05) {
                 console.log(`Found Order with total near ₹3.40: ${o._id} (Payable: ₹${o.payableAmount})`);
            }
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

scanEverything();
