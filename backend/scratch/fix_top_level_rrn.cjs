const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Order = require('../models/order.model').default;

async function fixTopLevelRRN() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: 'kuremedi' });
        
        const orders = await Order.find({ 'items.bankRRN': { $ne: null } });
        console.log(`Found ${orders.length} orders to fix top-level RRN`);

        for (const o of orders) {
            let firstRRN = null;
            let firstARN = null;
            
            for (const i of o.items) {
                if (i.bankRRN) firstRRN = i.bankRRN;
                if (i.bankARN) firstARN = i.bankARN;
                if (firstRRN) break;
            }

            if (firstRRN && !o.bankRRN) o.bankRRN = firstRRN;
            if (firstARN && !o.bankARN) o.bankARN = firstARN;
            
            if (o.isModified()) {
                await o.save();
                console.log(`Fixed Order: ${o._id}`);
            }
        }

        console.log('✅ ALL TOP-LEVEL RRNS FIXED');

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

fixTopLevelRRN();
