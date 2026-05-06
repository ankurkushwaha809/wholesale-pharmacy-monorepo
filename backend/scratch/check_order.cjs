
const mongoose = require('mongoose');
const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/kuremedi';

async function checkOrder() {
    try {
        await mongoose.connect(MONGO_URI);
        const db = mongoose.connection.db;
        
        // Search by various patterns
        const order = await db.collection('orders').findOne({
            $or: [
                { orderId: { $regex: 'AEA8BE30', $options: 'i' } },
                { payableAmount: 1.02 }
            ]
        });

        if (order) {
            console.log('--- ORDER DATA ---');
            console.log('ID:', order._id);
            console.log('Readable ID:', order.orderId);
            console.log('Status:', order.refundStatus);
            console.log('Error:', order.refundFailureReason || order.refundError);
            console.log('Razorpay Status:', order.refundGatewayStatus);
            console.log('Payment ID:', order.razorpayPaymentId);
        } else {
            console.log('Order AEA8BE30 not found.');
            // List last 5 orders
            const lastOrders = await db.collection('orders').find().sort({createdAt: -1}).limit(5).toArray();
            console.log('Last 5 orders:', lastOrders.map(o => ({ id: o._id, readable: o.orderId, amt: o.payableAmount })));
        }
        
    } catch (err) {
        console.error(err);
    } finally {
        process.exit();
    }
}

checkOrder();
