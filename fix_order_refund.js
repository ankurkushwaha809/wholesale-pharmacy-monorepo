
import mongoose from 'mongoose';
import Order from './backend/model/Order.js';

async function fixOrder() {
  try {
    await mongoose.connect('mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/kuremedi?appName=Cluster0');
    console.log('Connected to DB');

    const orderId = '6a045e1f93c0ef4c5b24d2bf';
    const order = await Order.findById(orderId);
    if (!order) {
      console.log('Order not found');
      return;
    }

    console.log('Current walletAmountRefunded:', order.walletAmountRefunded);
    
    // Set it to what actually happened (User got ₹25 so far)
    order.walletAmountRefunded = 25;
    order.walletRefunded = false; // Allow further wallet refunds
    
    await order.save();
    console.log('Order fixed. walletAmountRefunded set to 25. You can now click "Process Bank Refund" in Admin to get the rest (₹208 + ₹2).');

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

fixOrder();
