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

async function check() {
    try {
        const token = await getToken();
        
        const weight = Number(process.argv[2]) || 0.3;
        
        const params = {
            pickup_postcode: "110001",
            delivery_postcode: "201009",
            cod: 0,
            weight: weight,
            length: 10 * Math.pow(weight/0.3, 1/3), // Simple scaling
            breadth: 10 * Math.pow(weight/0.3, 1/3),
            height: 5 * Math.pow(weight/0.3, 1/3)
        };
        
        console.log("Checking serviceability for weight:", weight);
        
        const res = await axios.get(`${SHIPROCKET_API_BASE}/courier/serviceability/`, {
            headers: { Authorization: `Bearer ${token}` },
            params
        });
        
        const couriers = res.data.data.available_courier_companies;
        
        const sorted = couriers.map(c => ({
            id: c.courier_company_id,
            name: c.courier_name,
            rate: c.rate,
            total: c.total_charges,
            etd: c.etd
        })).sort((a, b) => a.rate - b.rate);
        
        console.table(sorted);
        
    } catch (err) {
        console.error("Error:", err.response?.data || err.message);
    }
}

check();
