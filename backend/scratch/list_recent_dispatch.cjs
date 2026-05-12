const mongoose = require('mongoose');

const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/?appName=Cluster0';
const DB_NAME = 'kuremedi';

async function run() {
    try {
        await mongoose.connect(MONGO_URI, { dbName: DB_NAME });
        const db = mongoose.connection.db;
        
        const orders = await db.collection('orders').find({}).sort({ createdAt: -1 }).limit(5).toArray();
        console.log('Recent Orders:', JSON.stringify(orders.map(o => ({
            id: o._id,
            orderNumber: o.orderNumber,
            status: o.status,
            customer: o.user?.name || o.delivery_address?.name
        })), null, 2));

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

run();
