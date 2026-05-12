const axios = require('axios');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

const SHIPROCKET_API_BASE = "https://apiv2.shiprocket.in/v1/external";

async function getShiprocketToken() {
    const res = await axios.post(`${SHIPROCKET_API_BASE}/auth/login`, {
        email: process.env.SHIPROCKET_EMAIL,
        password: process.env.SHIPROCKET_PASSWORD
    });
    return res.data.token;
}

async function debugByAwb(awb) {
    try {
        const token = await getShiprocketToken();
        const res = await axios.get(`${SHIPROCKET_API_BASE}/courier/track/awb/${awb}`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        
        const track = res.data.tracking_data;
        console.log("--- Shiprocket AWB Tracking ---");
        console.log("AWB:", awb);
        console.log("Status:", track.shipment_status);
        console.log("Status Code:", track.shipment_status_id);
        console.log("--------------------------------");
        
    } catch (err) {
        console.error("Debug Error:", err.response?.data || err.message);
    }
}

debugByAwb("369296494420");
