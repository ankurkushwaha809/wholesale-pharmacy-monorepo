const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const fetch = require('node-fetch');

const KEY_ID = process.env.RAZORPAY_KEY_ID;
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

async function deepSearchPaymentRRN() {
    try {
        const auth = Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64');
        const targetRRN = '650001468164';

        console.log('--- DEEP SEARCHING RAZORPAY PAYMENTS FOR SMS RRN ---');
        
        let skip = 0;
        const count = 100;

        for (let i = 0; i < 5; i++) {
            const response = await fetch(`https://api.razorpay.com/v1/payments?count=${count}&skip=${skip}`, {
                method: 'GET',
                headers: { 'Authorization': `Basic ${auth}` }
            });
            const data = await response.json();
            if (data.items) {
                console.log(`Searching page ${i+1}...`);
                for (const p of data.items) {
                    if (p.acquirer_data?.rrn === targetRRN || p.acquirer_data?.bank_transaction_id === targetRRN) {
                        console.log(`\n🎯🎯 MATCH FOUND IN PAYMENT! 🎯🎯`);
                        console.log(`Payment ID: ${p.id}`);
                        console.log(`Order ID: ${p.order_id}`);
                        console.log(`Amount: ₹${p.amount / 100}`);
                        return;
                    }
                }
                skip += count;
            } else break;
        }

        console.log('\nNo match found in the last 500 payments on Razorpay.');

    } catch (err) {
        console.error(err);
    }
}

deepSearchPaymentRRN();
