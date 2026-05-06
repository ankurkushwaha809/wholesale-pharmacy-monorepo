
const mongoose = require('mongoose');
const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/kuremedi';

async function check() {
    try {
        await mongoose.connect(MONGO_URI);
        const db = mongoose.connection.db;
        const today = new Date();
        today.setHours(0,0,0,0);
        
        // Find ANY logs from today, including successful ones or different errors
        const logs = await db.collection('refundauditlogs')
            .find({ 
                createdAt: { $gte: today }
            })
            .sort({ createdAt: -1 })
            .limit(20)
            .toArray();
            
        console.log('ALL TODAY LOGS:', JSON.stringify(logs.map(l => ({
            time: l.createdAt,
            type: l.operationType,
            error: l.errorCode,
            msg: l.errorMessage,
            amount: l.refundAmount
        })), null, 2));
        
    } catch (err) {
        console.error(err);
    } finally {
        process.exit();
    }
}

check();
