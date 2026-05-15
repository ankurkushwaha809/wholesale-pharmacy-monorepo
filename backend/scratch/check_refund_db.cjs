const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

// Import Order Model (Handle ES Module default export)
const Order = require('../models/order.model').default;

async function checkOrder() {
    try {
        console.log('Connecting to DB...');
        const uri = process.env.MONGO_URI;
        const dbName = process.env.MONGO_DB_NAME || 'kuremedi';
        
        await mongoose.connect(uri, { dbName });
        console.log('Connected to DB:', dbName);

        const orderId = '6a057ec7b55340ce1b3c3633';
        const order = await Order.findById(orderId).lean();

        if (!order) {
            console.log('Order not found!');
            return;
        }

        console.log('\n--- ORDER SUMMARY ---');
        console.log('Order ID:      ', order._id);
        console.log('Status:        ', order.status);
        console.log('Payable Amount: ₹', order.payableAmount);
        console.log('Razorpay Paid: ₹', order.razorpayAmount);
        console.log('Wallet Paid:   ₹', order.walletAmount);
        console.log('---------------------------');
        console.log('Total Bank Refunded:   ₹', order.razorpayAmountRefunded || 0);
        console.log('Total Wallet Refunded: ₹', order.walletAmountRefunded || 0);
        console.log('Refund ID (Main):      ', order.razorpayRefundId || 'N/A');

        console.log('\n--- ITEMS REFUND DETAILS ---');
        (order.items || []).forEach((item, idx) => {
            if (item.isCancelled) {
                console.log(`Item ${idx + 1}: ${item.productName || 'N/A'}`);
                console.log(`  Price: ₹${item.price}`);
                console.log(`  Refund Gateway Amt: ₹${item.refundGatewayAmount || 0}`);
                console.log(`  Refund Wallet Amt:  ₹${item.refundWalletAmount || 0}`);
                console.log(`  Specific Refund ID: ${item.refundId || 'N/A'}`);
                console.log('  ---------------------------');
            }
        });

    } catch (err) {
        console.error('Error:', err);
    } finally {
        await mongoose.connection.close();
    }
}

checkOrder();
