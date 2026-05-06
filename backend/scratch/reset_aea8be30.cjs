
const mongoose = require('mongoose');
const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/kuremedi';

async function reset() {
    try {
        await mongoose.connect(MONGO_URI);
        const db = mongoose.connection.db;
        
        const result = await db.collection('orders').updateOne(
            { _id: new mongoose.Types.ObjectId('69fb6cecdba2ebfbaea8be30') },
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
            console.log('Order AEA8BE30 reset successfully');
        } else {
            console.log('Order not found');
        }
        
    } catch (err) {
        console.error(err);
    } finally {
        process.exit();
    }
}

reset();
