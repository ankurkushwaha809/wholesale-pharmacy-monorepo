const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function checkSpecificOrder() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const orderId = '6a057ec7b55340ce1b3c3633';
        const order = await Order.findById(orderId).lean();

        console.log(`--- ITEMS IN ORDER ${orderId} ---`);
        order.items.forEach(i => {
            console.log(`Product: ${i.productName} | Price: ₹${i.price} | Qty: ${i.quantity} | Total: ₹${i.lineTotal} | Cancelled: ${i.isCancelled}`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

checkSpecificOrder();
