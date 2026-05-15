const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const fetch = require('node-fetch');

const KEY_ID = process.env.RAZORPAY_KEY_ID;
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

async function searchRazorpayDeep() {
    try {
        const auth = Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64');
        const targetRRN = '650001468164';
        const targetAmt = 3.40;

        console.log('--- FETCHING EXTENDED REFUND HISTORY FROM RAZORPAY ---');
        
        let allRefunds = [];
        let skip = 0;
        const count = 100;

        // Fetch up to 3 pages
        for (let i = 0; i < 3; i++) {
            const response = await fetch(`https://api.razorpay.com/v1/refunds?count=${count}&skip=${skip}`, {
                method: 'GET',
                headers: { 'Authorization': `Basic ${auth}` }
            });
            const data = await response.json();
            if (data.items) {
                allRefunds = allRefunds.concat(data.items);
                skip += count;
            } else break;
        }

        console.log(`Searching through ${allRefunds.length} refunds...`);

        for (const refund of allRefunds) {
            const rrn = refund.acquirer_data?.rrn;
            const amt = refund.amount / 100;
            
            if (rrn === targetRRN || amt === targetAmt || Math.abs(amt - targetAmt) <= 0.05) {
                console.log(`\n🎯🎯 MATCH FOUND IN RAZORPAY! 🎯🎯`);
                console.log(`Refund ID: ${refund.id}`);
                console.log(`Payment ID: ${refund.payment_id}`);
                console.log(`Amount: ₹${amt}`);
                console.log(`RRN: ${rrn || 'N/A'}`);
                console.log(`Date: ${new Date(refund.created_at * 1000)}`);
                
                // Try to find if this payment is in our DB
                return;
            }
        }

        console.log('\nNo match found in the last 300 refunds on Razorpay.');

    } catch (err) {
        console.error(err);
    }
}

searchRazorpayDeep();
