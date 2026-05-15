const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function identifyProduct() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const targetAmounts = [1.03, 3.40];
        
        // Find orders where any item has a refund amount matching these
        const orders = await Order.find({
            'items.refundAmount': { $in: targetAmounts }
        }).lean();

        console.log(`--- SCANNING FOR REFUND AMOUNTS: ${targetAmounts.join(', ')} ---`);

        if (orders.length === 0) {
            console.log('No exact matches found in items. Checking total refund amounts...');
            const totalMatches = await Order.find({
                refundAmount: { $in: targetAmounts }
            }).lean();
            
            totalMatches.forEach(o => {
                console.log(`Match Found! Order ID: ${o._id} | Total Refund: ${o.refundAmount}`);
                o.items.filter(i => i.isCancelled).forEach(i => {
                    console.log(` - Product: ${i.productName} | Item Total: ${i.lineTotal}`);
                });
            });
        }

        orders.forEach(o => {
            console.log(`\nMatch Found in Order: ${o._id}`);
            o.items.forEach(i => {
                if (targetAmounts.includes(i.refundAmount) || targetAmounts.includes(i.lineTotal)) {
                    console.log(`✅ PRODUCT IDENTIFIED: ${i.productName}`);
                    console.log(`   Refund Amount: ₹${i.refundAmount || i.lineTotal}`);
                    console.log(`   Status: ${i.refundStatus}`);
                }
            });
        });

        // Also check specifically for the RRN from the SMS
        const rrnFromSMS = '613386920462';
        const rrnMatch = await Order.findOne({
            $or: [{ bankRRN: rrnFromSMS }, { razorpayRRN: rrnFromSMS }]
        }).lean();
        
        if (rrnMatch) {
            console.log(`\n🎯 EXACT RRN MATCH FOUND!`);
            console.log(`Order ID: ${rrnMatch._id}`);
            rrnMatch.items.filter(i => i.isCancelled).forEach(i => {
                console.log(` - Product: ${i.productName}`);
            });
        } else {
             console.log(`\nNo direct RRN match for ${rrnFromSMS} in DB yet.`);
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

identifyProduct();
