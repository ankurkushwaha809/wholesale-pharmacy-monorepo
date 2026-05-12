const axios = require('axios');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

const SHIPROCKET_API_BASE = "https://apiv2.shiprocket.in/v1/external";

async function getToken() {
    const res = await axios.post(`${SHIPROCKET_API_BASE}/auth/login`, {
        email: process.env.SHIPROCKET_EMAIL,
        password: process.env.SHIPROCKET_PASSWORD
    });
    return res.data.token;
}

async function deepDive() {
    try {
        const token = await getToken();
        
        const params = {
            pickup_postcode: "110001",
            delivery_postcode: "201009",
            cod: 0,
            weight: 1.5, // 1.5kg volumetric
            length: 24,
            breadth: 24,
            height: 12
        };
        
        console.log("Deep dive for:", params);
        
        const res = await axios.get(`${SHIPROCKET_API_BASE}/courier/serviceability/`, {
            headers: { Authorization: `Bearer ${token}` },
            params
        });
        
        const couriers = res.data.data.available_courier_companies;
        
        // Let's look at the FIRST courier in detail
        if (couriers.length > 0) {
            const c = couriers[0];
            console.log("--- FULL COURIER DATA SAMPLE ---");
            console.log(JSON.stringify(c, null, 2));
            console.log("--------------------------------");
            
            console.log("\n--- SUMMARY OF ALL COURIERS ---");
            couriers.forEach(curr => {
                console.log(`${curr.courier_name}: Rate=${curr.rate}, Freight=${curr.freight_charge}, Total=${curr.total_charges}, Others=${curr.other_charges || 0}`);
            });
        }
        
    } catch (err) {
        console.error("Error:", err.response?.data || err.message);
    }
}

deepDive();
