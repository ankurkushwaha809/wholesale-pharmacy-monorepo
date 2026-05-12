const mongoose = require('mongoose');
const axios = require('axios');

const SHIPROCKET_EMAIL = 'ankurkushwaha809@gmail.com';
const SHIPROCKET_PASSWORD = 'RGn5II@du5k45IR40H3yu8a$WJkITduC';
const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/?appName=Cluster0';
const DB_NAME = 'kuremedi';

const ORDER_NUMBER = 'D77269D7';

async function run() {
    try {
        await mongoose.connect(MONGO_URI, { dbName: DB_NAME });
        const db = mongoose.connection.db;
        
        const order = await db.collection('orders').findOne({ orderNumber: ORDER_NUMBER });
        if (!order) {
            console.log('Order not found');
            return;
        }

        const srOrderId = order.shiprocketOrderId;
        const courierId = order.shiprocketCourierId || 24; // Default to a common one if missing

        console.log(`Found Order ${ORDER_NUMBER} (SR ID: ${srOrderId})`);
        console.log('Logging in to Shiprocket...');
        const authRes = await axios.post('https://apiv2.shiprocket.in/v1/external/auth/login', {
            email: SHIPROCKET_EMAIL,
            password: SHIPROCKET_PASSWORD
        });
        const token = authRes.data.token;
        console.log('Login successful.');

        console.log('Generating AWB on Shiprocket...');
        const awbRes = await axios.post('https://apiv2.shiprocket.in/v1/external/courier/assign/awb', {
            shipment_id: order.shiprocketShipmentId || srOrderId, // Often shipment_id is same as order_id or stored separately
            courier_id: courierId
        }, {
            headers: { Authorization: `Bearer ${token}` }
        });
        console.log('AWB Response:', JSON.stringify(awbRes.data, null, 2));

        if (awbRes.data.status === 200 || awbRes.data.awb_assign_status === 1) {
            const awbNumber = awbRes.data.response.data.awb_code;
            console.log(`Successfully assigned AWB: ${awbNumber}`);
            
            console.log('Updating MongoDB status to DISPATCHED...');
            await db.collection('orders').updateOne(
                { _id: order._id },
                { $set: { 
                    status: 'DISPATCHED', 
                    shiprocketAwb: awbNumber,
                    dispatchedAt: new Date()
                } }
            );
            console.log('Order status updated in DB.');
        } else {
            console.error('Failed to assign AWB:', awbRes.data.message);
        }

    } catch (err) {
        console.error('Error Details:', err.response ? JSON.stringify(err.response.data, null, 2) : err.message);
    } finally {
        await mongoose.connection.close();
    }
}

run();
