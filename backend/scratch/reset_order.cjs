
const mongoose = require('mongoose');
const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/kuremedi';

async function reset() {
    try {
        await mongoose.connect(MONGO_URI);
        const db = mongoose.connection.db;
        
        const result = await db.collection('orders').updateOne(
            { payableAmount: 1.02 },
            { 
                $set: { 
                    refundStatus: 'none', 
                    paymentStatus: 'paid', 
                    refundFailureReason: null, 
                    refundId: null,
                    refundInProgress: false
                } 
            }
        );

        if (result.modifiedCount > 0) {
            console.log('Order reset successfully for amount 1.02');
        } else {
            console.log('No order found with amount 1.02 to reset');
        }
        
    } catch (err) {
        console.error(err);
    } finally {
        process.exit();
    }
}

reset();
