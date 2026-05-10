
const mongoose = require('mongoose');
require('dotenv').config();

const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
const dbName = process.env.MONGO_DB_NAME || "kuremedi";

async function checkOrderState() {
    try {
        await mongoose.connect(mongoUri, { dbName });
        const Order = mongoose.model('Order', new mongoose.Schema({}, { strict: false }));

        // Find by partial ID match or exact ID
        const orders = await Order.find({ orderId: /aad522d4/i });
        console.log(`Found ${orders.length} orders matching 'aad522d4'`);

        if (orders.length > 0) {
            console.log("ORDER STATE:");
            console.log(JSON.stringify(orders[0], null, 2));
        } else {
            // Try searching by _id if orderId is different
            const allOrders = await Order.find().sort({ createdAt: -1 }).limit(1);
            console.log("MOST RECENT ORDER STATE:");
            console.log(JSON.stringify(allOrders[0], null, 2));
        }

        process.exit(0);
    } catch (err) {
        console.error("Error:", err);
        process.exit(1);
    }
}

checkOrderState();
