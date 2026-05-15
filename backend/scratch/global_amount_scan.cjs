const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function globalAmountScan() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const targets = [1.03, 3.40, 1.02, 3.39, 3.41];
        
        console.log(`--- SCANNING ALL CANCELLED ITEMS ---`);
        const orders = await Order.find({ 'items.isCancelled': true }).lean();
        
        const matches = [];

        orders.forEach(o => {
            o.items.forEach(i => {
                if (i.isCancelled) {
                    const amt = i.refundAmount || i.lineTotal;
                    targets.forEach(t => {
                        if (Math.abs(amt - t) <= 0.02) {
                            matches.push({
                                orderId: o._id,
                                product: i.productName,
                                amount: amt,
                                target: t
                            });
                        }
                    });
                }
            });
        });

        if (matches.length > 0) {
            console.log(`Found ${matches.length} potential item matches:`);
            matches.forEach(m => {
                console.log(`- Order: ${m.orderId} | Product: ${m.product} | Amount: ₹${m.amount.toFixed(2)} (Target: ₹${m.target})`);
            });
        } else {
            console.log('No item matches found.');
        }

        console.log('\n--- SCANNING TOTAL ORDER REFUNDS ---');
        const totalMatches = await Order.find({
            refundAmount: { $gte: 1.00, $lte: 4.00 }
        }).lean();
        
        totalMatches.forEach(o => {
            console.log(`Order: ${o._id} | Total Refund: ₹${o.refundAmount.toFixed(2)}`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

globalAmountScan();
