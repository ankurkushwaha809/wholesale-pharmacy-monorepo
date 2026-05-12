const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

const OrderSchema = new mongoose.Schema({}, { strict: false });
const Order = mongoose.model('Order', OrderSchema);

async function checkDb() {
    try {
        const uri = process.env.MONGO_URI;
        await mongoose.connect(uri, { dbName: "kuremedi" });
        
        // Use the ObjectId from previous logs
        const orderId = "6a0306f8f9b039b6d772662d";
        const order = await Order.findById(orderId).lean();
        
        if (!order) {
            console.log("Order not found with ID:", orderId);
            return;
        }
        
        console.log("--- DB Order Details ---");
        console.log("ID:", order._id);
        console.log("Custom ID:", order.orderId);
        console.log("Status:", order.status);
        console.log("SR Order ID:", order.shiprocketOrderId);
        console.log("SR Shipment ID:", order.shiprocketShipmentId);
        console.log("Charge Amount:", order.shiprocketChargeAmount);
        console.log("------------------------");
        
    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

checkDb();
