const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const fetch = require('node-fetch');

const KEY_ID = process.env.RAZORPAY_KEY_ID;
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

async function dumpRefunds() {
    try {
        const auth = Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64');
        const response = await fetch('https://api.razorpay.com/v1/refunds?count=100', {
            method: 'GET',
            headers: { 'Authorization': `Basic ${auth}` }
        });

        const data = await response.json();
        console.log('--- RECENT REFUNDS DATA ---');
        data.items.forEach(r => {
            console.log(`ID: ${r.id} | Amt: ₹${r.amount/100} | Status: ${r.status} | RRN: ${r.acquirer_data?.rrn || 'N/A'}`);
        });

    } catch (err) {
        console.error(err);
    }
}

dumpRefunds();
