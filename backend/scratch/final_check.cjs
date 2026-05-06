
const mongoose = require('mongoose');
const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/kuremedi';

async function finalCheck() {
    try {
        await mongoose.connect(MONGO_URI);
        const db = mongoose.connection.db;
        
        const orders = await db.collection('orders')
            .find({ createdAt: { $gt: new Date('2026-05-05T00:00:00Z') } })
            .toArray();

        console.log(`Found ${orders.length} orders created after May 05`);
        orders.forEach(o => {
            console.log(`ID: ${o._id} | Readable: ${o.orderId} | Date: ${o.createdAt} | Status: ${o.refundStatus}`);
        });
        
    } catch (err) {
        console.error(err);
    } finally {
        process.exit();
    }
}

finalCheck();
