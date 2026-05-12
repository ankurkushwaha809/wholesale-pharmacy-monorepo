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
        
        const arg = process.argv[2];
        let query = {};
        
        if (arg) {
            if (mongoose.Types.ObjectId.isValid(arg)) {
                query = { _id: arg };
            } else {
                query = { orderId: arg };
            }
        }
        
        const order = arg ? await Order.findOne(query).lean() : null;
        
        if (!order) {
            console.log("Order not found. Recent orders:");
            const orders = await Order.find({}).sort({ createdAt: -1 }).limit(10).lean();
            orders.forEach(o => console.log(o._id, o.status, o.orderId || 'no-id'));
            return;
        }
        
        console.log(JSON.stringify(order, null, 2));
    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

checkDb();
