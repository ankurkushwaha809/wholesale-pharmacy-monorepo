const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const WebhookEvent = require('../models/WebhookEvent').default;

async function scanWebhooks() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const rrn = '650001468164';
        const amt = 3.40;

        console.log(`--- SCANNING WEBHOOK EVENTS ---`);
        const events = await WebhookEvent.find({}).lean();
        
        for (const e of events) {
            const str = JSON.stringify(e);
            if (str.includes(rrn)) {
                console.log(`🎯 FOUND RRN in Webhook Event: ${e._id}`);
                console.log(JSON.stringify(e, null, 2));
            }
            if (str.includes('3.40') || str.includes('340')) {
                 console.log(`Potential amount match in Webhook Event: ${e._id}`);
            }
        }

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

scanWebhooks();
