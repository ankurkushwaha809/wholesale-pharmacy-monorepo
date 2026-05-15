const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const WebhookEvent = require('../models/WebhookEvent').default;

async function scanWebhooks() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const orderId = '6a057ec7b55340ce1b3c3633';
        const refundId = 'rfnd_SpZsst8uFVxrNx';
        const paymentId = 'pay_SpATRPc8IjlLLy';

        const events = await WebhookEvent.find({
            $or: [
                { orderId: orderId },
                { razorpayRefundId: refundId },
                { razorpayPaymentId: paymentId }
            ]
        }).sort({ createdAt: -1 }).lean();

        console.log(`--- FOUND ${events.length} EVENTS FOR THE ORDER ---`);

        events.forEach(ev => {
            console.log(`\nEvent Type: ${ev.eventType} | Status: ${ev.status}`);
            const acquirer = ev.payload?.refund?.entity?.acquirer_data || ev.payload?.payment?.entity?.acquirer_data;
            if (acquirer) {
                console.log('Acquirer Data:', JSON.stringify(acquirer, null, 2));
            } else {
                console.log('No acquirer data in payload');
            }
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

scanWebhooks();
