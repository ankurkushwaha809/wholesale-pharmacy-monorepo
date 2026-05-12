const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

const OrderSchema = new mongoose.Schema({}, { strict: false });
const Order = mongoose.model('Order', OrderSchema);

async function checkDb() {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        const order = await Order.findOne({ _id: "ORD-d77269d7" }).lean();
        if (!order) {
            // Try by normalized ID
            const orders = await Order.find({}).sort({ createdAt: -1 }).limit(10).lean();
            console.log("Recent Orders in DB:");
            orders.forEach(o => console.log(o._id, o.status, o.shiprocketOrderId));
            return;
        }
        console.log("--- DB Order Details ---");
        console.log("ID:", order._id);
        console.log("Status:", order.status);
        console.log("SR Order ID:", order.shiprocketOrderId);
        console.log("SR Shipment ID:", order.shiprocketShipmentId);
        console.log("Courier Rate:", order.shiprocketCourierRate);
        console.log("Shipping Charge:", order.shippingCharge);
        console.log("------------------------");
    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

checkDb();
