const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function fuzzySearch() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const target1 = 1.03;
        const target2 = 3.40;
        const tolerance = 0.05;

        console.log(`--- FUZZY SCANNING (+/- ${tolerance}) ---`);

        const orders = await Order.find({
            $or: [
                { 'items.lineTotal': { $gte: target1 - tolerance, $lte: target1 + tolerance } },
                { 'items.lineTotal': { $gte: target2 - tolerance, $lte: target2 + tolerance } },
                { 'items.refundAmount': { $gte: target1 - tolerance, $lte: target1 + tolerance } },
                { 'items.refundAmount': { $gte: target2 - tolerance, $lte: target2 + tolerance } }
            ]
        }).lean();

        console.log(`Found ${orders.length} potential orders.`);

        orders.forEach(o => {
            console.log(`\nOrder ID: ${o._id}`);
            o.items.forEach(i => {
                const amt = i.refundAmount || i.lineTotal;
                if (Math.abs(amt - target1) <= tolerance || Math.abs(amt - target2) <= tolerance) {
                    console.log(`✅ POTENTIAL PRODUCT: ${i.productName}`);
                    console.log(`   Price/Refund: ₹${amt.toFixed(2)}`);
                    console.log(`   Is Cancelled: ${i.isCancelled}`);
                }
            });
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

fuzzySearch();
