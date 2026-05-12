const mongoose = require('mongoose');
const axios = require('axios');

const SHIPROCKET_EMAIL = 'ankurkushwaha809@gmail.com';
const SHIPROCKET_PASSWORD = 'RGn5II@du5k45IR40H3yu8a$WJkITduC';
const MONGO_URI = 'mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/?appName=Cluster0';
const DB_NAME = 'kuremedi';

const ORDER_ID = '6a03086af9b039b6d77269d7';

async function run() {
    try {
        await mongoose.connect(MONGO_URI, { dbName: DB_NAME });
        const db = mongoose.connection.db;
        
        const order = await db.collection('orders').findOne({ _id: new mongoose.Types.ObjectId(ORDER_ID) });
        if (!order) {
            console.log('Order not found');
            return;
        }

        console.log(`Processing Order ${ORDER_ID}`);
        console.log('Logging in to Shiprocket...');
        const authRes = await axios.post('https://apiv2.shiprocket.in/v1/external/auth/login', {
            email: SHIPROCKET_EMAIL,
            password: SHIPROCKET_PASSWORD
        });
        const token = authRes.data.token;
        console.log('Login successful.');

        // Step 1: Create Order in Shiprocket
        console.log('Order Keys:', Object.keys(order));
        console.log('Pushing order to Shiprocket...');
        
        const orderItems = [];
        console.log(`Order has ${order.cartItems?.length || 0} cart items`);
        for (const item of order.cartItems || []) {
            const pid = item.product || item.productId || item._id;
            if (!pid) continue;
            
            // Try different product collections if needed
            let product = await db.collection('products').findOne({ _id: new mongoose.Types.ObjectId(pid) });
            if (!product) {
                product = await db.collection('all_products').findOne({ _id: new mongoose.Types.ObjectId(pid) });
            }
            
            orderItems.push({
                name: product?.name || "Medicine",
                sku: pid.toString(),
                units: Number(item.quantity || 1),
                selling_price: Number(item.price || item.priceAtTimeOfOrder || 45), // Fallback to 45 for testing
                discount: 0,
                tax: 0,
                hsn: product?.hsn || ""
            });
        }

        const payload = {
            order_id: "ORD-" + order._id.toString().slice(-8),
            order_date: new Date(order.createdAt).toISOString().split('T')[0],
            pickup_location: "work", 
            billing_customer_name: order.customerName || "Customer",
            billing_last_name: "User",
            billing_address: order.address || "Address",
            billing_city: "City",
            billing_pincode: order.pincode || "110001",
            billing_state: "Delhi",
            billing_country: "India",
            billing_email: order.user?.email || "customer@example.com",
            billing_phone: (order.user?.mobile || "8527846863").toString().replace(/[^0-9]/g, '').slice(-10),
            shipping_customer_name: order.customerName || "Customer",
            shipping_last_name: "User",
            shipping_address: order.address || "Address",
            shipping_city: "City",
            shipping_pincode: order.pincode || "110001",
            shipping_state: "Delhi",
            shipping_country: "India",
            shipping_email: order.user?.email || "customer@example.com",
            shipping_phone: (order.user?.mobile || "8527846863").toString().replace(/[^0-9]/g, '').slice(-10),
            shipping_is_billing: true,
            order_items: orderItems,
            payment_method: "Prepaid",
            sub_total: order.payableAmount || 235,
            length: 10,
            breadth: 10,
            height: 5,
            weight: order.totalWeight || 0.3
        };

        console.log('Final Payload:', JSON.stringify(payload, null, 2));

        const createRes = await axios.post('https://apiv2.shiprocket.in/v1/external/orders/create/adhoc', payload, {
            headers: { Authorization: `Bearer ${token}` }
        });
        console.log('Create Order Response:', JSON.stringify(createRes.data, null, 2));

        if (createRes.data.order_id) {
            const srOrderId = createRes.data.order_id;
            const shipmentId = createRes.data.shipment_id;

            console.log(`Order created in SR. ID: ${srOrderId}`);

            // Step 2: Get Serviceability to find a valid courier
            console.log('Fetching available couriers...');
            const serviceRes = await axios.get('https://apiv2.shiprocket.in/v1/external/courier/serviceability/', {
                headers: { Authorization: `Bearer ${token}` },
                params: {
                    pickup_postcode: "201301",
                    delivery_postcode: order.pincode || "110001",
                    weight: order.totalWeight || 0.3,
                    cod: 0
                }
            });
            
            const availableCouriers = serviceRes.data?.data?.available_courier_companies;
            if (!availableCouriers || availableCouriers.length === 0) {
                console.error('No couriers available for this route.');
                return;
            }
            
            const bestCourier = availableCouriers[0];
            const bestCourierId = bestCourier.courier_company_id;
            console.log(`Best Courier found: ${bestCourier.courier_name} (ID: ${bestCourierId}) at rate ${bestCourier.rate}`);

            // Step 3: Assign AWB
            console.log('Assigning AWB...');
            const awbRes = await axios.post('https://apiv2.shiprocket.in/v1/external/courier/assign/awb', {
                shipment_id: shipmentId,
                courier_id: bestCourierId
            }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            console.log('AWB Response:', JSON.stringify(awbRes.data, null, 2));

            if (awbRes.data.status === 200 || (awbRes.data.response && awbRes.data.response.data && awbRes.data.response.data.awb_code)) {
                const awbNumber = awbRes.data.response.data.awb_code;
                console.log(`AWB Assigned: ${awbNumber}`);

                // Step 4: Update MongoDB
                await db.collection('orders').updateOne(
                    { _id: order._id },
                    { $set: { 
                        status: 'DISPATCHED',
                        shiprocketOrderId: srOrderId,
                        shiprocketShipmentId: shipmentId,
                        shiprocketAwb: awbNumber,
                        shiprocketCourierId: bestCourierId,
                        shiprocketCourierName: bestCourier.courier_name,
                        dispatchedAt: new Date()
                    } }
                );
                console.log('DB Updated successfully.');
            }
        }

    } catch (err) {
        console.error('Error:', err.response ? JSON.stringify(err.response.data, null, 2) : err.message);
    } finally {
        await mongoose.connection.close();
    }
}

run();
