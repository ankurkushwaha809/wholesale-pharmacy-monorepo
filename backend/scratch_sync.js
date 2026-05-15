import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { syncRazorpayRefundTracking } from './utils/razorpayRefundTracking.js';
import Order from './models/order.model.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = 'C:\\Users\\Ankur Kushwaha\\Desktop\\lucent-app\\backend\\.env';

dotenv.config({ path: envPath });

async function runSync() {
    try {
        if (!process.env.MONGO_URI) {
            console.error('MONGO_URI is missing!');
            process.exit(1);
        }

        await mongoose.connect(process.env.MONGO_URI, { dbName: 'kuremedi' });
        console.log('Connected to DB');

        const orderId = '6a04d4006f8238a8afd1951e';
        const o = await Order.findOne({ orderId });

        if (!o) {
            console.log('ORDER NOT FOUND');
            return;
        }

        console.log(`Syncing order ${orderId}...`);
        // CORRECTED CALL SIGNATURE
        await syncRazorpayRefundTracking(o, { force: true });
        
        console.log(`Final paymentRRN in script: ${o.paymentRRN}`);
        await o.save();
        console.log('Order saved');

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

runSync();
