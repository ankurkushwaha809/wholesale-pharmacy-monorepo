
const mongoose = require('mongoose');
const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/kuremedi';

async function checkLogs() {
    try {
        await mongoose.connect(MONGO_URI);
        const db = mongoose.connection.db;
        
        const logs = await db.collection('refundauditlogs')
            .find({})
            .sort({ createdAt: -1 })
            .limit(10)
            .toArray();

        console.log('--- LATEST AUDIT LOGS ---');
        logs.forEach((l, i) => {
            console.log(`${i+1}. [${l.createdAt}] Type: ${l.operationType} | Error: ${l.errorMessage || l.gatewayErrorMessage || 'None'}`);
        });
        
    } catch (err) {
        console.error(err);
    } finally {
        process.exit();
    }
}

checkLogs();
