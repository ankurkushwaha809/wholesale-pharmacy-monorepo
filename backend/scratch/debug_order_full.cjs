const mongoose = require('mongoose');

const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/?appName=Cluster0';
const DB_NAME = 'kuremedi';

const ORDER_ID = '6a03086af9b039b6d77269d7';

async function run() {
    try {
        await mongoose.connect(MONGO_URI, { dbName: DB_NAME });
        const db = mongoose.connection.db;
        
        const order = await db.collection('orders').findOne({ _id: new mongoose.Types.ObjectId(ORDER_ID) });
        console.log('Order Details:', JSON.stringify(order, null, 2));

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

run();
