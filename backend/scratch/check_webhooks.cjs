const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const WebhookEvent = require('../models/WebhookEvent').default;

async function checkWebhooks() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const refundId = 'rfnd_SpZsst8uFVxrNx';
        // The field might be different, let's use a broader search
        const events = await WebhookEvent.find({}).sort({ createdAt: -1 }).limit(100).lean();

        console.log(`--- SCANNING LAST 100 WEBHOOK EVENTS ---`);
        
        const matching = events.filter(ev => {
            const str = JSON.stringify(ev);
            return str.includes(refundId);
        });

        console.log(`Found ${matching.length} matching events.`);

        matching.forEach(ev => {
            console.log('\nEvent ID:', ev._id);
            console.log('Event Type:', ev.event || ev.body?.event);
            console.log('Full Event:', JSON.stringify(ev, null, 2));
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

checkWebhooks();
