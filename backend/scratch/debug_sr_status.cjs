const axios = require('axios');
const mongoose = require('mongoose');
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

async function debugOrder(orderId) {
    try {
        const token = await getShiprocketToken();
        
        // Fetch order details from Shiprocket
        const res = await axios.get(`${SHIPROCKET_API_BASE}/orders/show/${orderId}`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        
        const data = res.data.data;
        console.log("--- Shiprocket Order Details ---");
        console.log("ID:", data.id);
        console.log("Status:", data.status);
        console.log("Status Code:", data.status_code);
        console.log("Shipment ID:", data.shipments?.[0]?.id);
        console.log("AWB:", data.shipments?.[0]?.awb_code);
        console.log("--------------------------------");
        
    } catch (err) {
        console.error("Debug Error:", err.response?.data || err.message);
    }
}

// We know the Shiprocket ID from previous logs for ORD-d77269d7 is likely 547285641
debugOrder("547285641");
