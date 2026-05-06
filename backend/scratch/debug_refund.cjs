
const mongoose = require('mongoose');
const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/kuremedi';

async function check() {
    try {
        await mongoose.connect(MONGO_URI);
        const db = mongoose.connection.db;
        
        // Search for recent failed orders
        const orders = await db.collection('orders')
            .find({ refundStatus: 'failed' })
            .sort({ updatedAt: -1 })
            .limit(1)
            .toArray();

        if (orders.length > 0) {
            const o = orders[0];
            console.log('--- FAILED ORDER FOUND ---');
            console.log('ID:', o._id);
            console.log('Amount:', o.payableAmount);
            console.log('Refund Speed attempted:', o.refundSpeed || 'N/A');
            console.log('Refund Failure Reason:', o.refundFailureReason || o.refundError || 'Unknown');
            console.log('Full Order:', JSON.stringify(o, null, 2));
        } else {
            console.log('No failed orders found in the last few minutes.');
        }
        
    } catch (err) {
        console.error(err);
    } finally {
        process.exit();
    }
}

check();
