
const mongoose = require('mongoose');
const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/kuremedi';

async function check() {
    try {
        await mongoose.connect(MONGO_URI);
        const db = mongoose.connection.db;
        
        const log = await db.collection('refundauditlogs')
            .findOne({ 
                errorCode: { $ne: 'CIRCUIT_BREAKER_OPEN' }
            }, { 
                sort: { createdAt: -1 } 
            });
            
        console.log('LATEST REAL ERROR LOG:', JSON.stringify(log, null, 2));
        
    } catch (err) {
        console.error(err);
    } finally {
        process.exit();
    }
}

check();
