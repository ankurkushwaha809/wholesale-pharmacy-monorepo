const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const fetch = require('node-fetch');

const KEY_ID = process.env.RAZORPAY_KEY_ID;
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

async function searchRazorpayRefunds() {
    try {
        const auth = Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64');
        
        console.log('--- FETCHING RECENT REFUNDS FROM RAZORPAY ---');
        
        // Fetch last 100 refunds
        const response = await fetch('https://api.razorpay.com/v1/refunds?count=100', {
            method: 'GET',
            headers: { 'Authorization': `Basic ${auth}` }
        });

        const data = await response.json();
        if (!data.items) {
            console.error('Failed to fetch refunds:', data);
            return;
        }

        const targetRRN = '613386920462';
        const targetRRN2 = '650001468164';

        console.log(`Searching through ${data.items.length} refunds...`);

        for (const refund of data.items) {
            const rrn = refund.acquirer_data?.rrn;
            const arn = refund.acquirer_data?.arn;
            
            if (rrn === targetRRN || arn === targetRRN || rrn === targetRRN2 || arn === targetRRN2) {
                console.log(`\n🎯🎯 MATCH FOUND IN RAZORPAY! 🎯🎯`);
                console.log(`Refund ID: ${refund.id}`);
                console.log(`Payment ID: ${refund.payment_id}`);
                console.log(`Amount: ₹${refund.amount / 100}`);
                console.log(`Status: ${refund.status}`);
                console.log(`RRN: ${rrn}`);
                console.log(`ARN: ${arn}`);
                return;
            }
        }

        console.log('\nNo match found in the last 100 refunds on Razorpay.');

    } catch (err) {
        console.error('Error:', err.message);
    }
}

searchRazorpayRefunds();
