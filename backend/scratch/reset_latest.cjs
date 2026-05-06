
const mongoose = require('mongoose');
const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/kuremedi';

async function reset() {
    try {
        await mongoose.connect(MONGO_URI);
        const db = mongoose.connection.db;
        
        const result = await db.collection('orders').updateOne(
            { orderId: '0994269c' },
            { 
                $set: { 
                    refundStatus: 'none', 
                    paymentStatus: 'paid', 
                    refundFailureReason: null, 
                    refundId: null,
                    refundInProgress: false,
                    walletRefunded: false // Reset wallet too if needed
                } 
            }
        );

        console.log('Order 0994269c reset successfully');
        
    } catch (err) {
        console.error(err);
    } finally {
        process.exit();
    }
}

reset();
