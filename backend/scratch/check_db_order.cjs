const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

// Define schema with _id as String to prevent casting errors
const OrderSchema = new mongoose.Schema({
    _id: String
}, { strict: false });
const Order = mongoose.model('Order', OrderSchema);

async function checkDb() {
    try {
        const uri = process.env.MONGO_URI;
        await mongoose.connect(uri, { dbName: "kuremedi" });
        
        const order = await Order.findOne({ 
            _id: { $in: ["D772662D", "ORD-d772662d", "ORD-D772662D", "d772662d"] } 
        }).lean();
        
        if (!order) {
            console.log("Order not found. Recent orders:");
            const orders = await Order.find({}).sort({ createdAt: -1 }).limit(5).lean();
            orders.forEach(o => console.log(o._id, o.status));
            return;
        }
        
        console.log("--- DB Order Details ---");
        console.log("ID:", order._id);
        console.log("Status:", order.status);
        console.log("SR Order ID:", order.shiprocketOrderId);
        console.log("Charge Amount:", order.shiprocketChargeAmount);
        console.log("------------------------");
    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

checkDb();
