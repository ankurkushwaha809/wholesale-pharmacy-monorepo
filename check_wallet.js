
import mongoose from 'mongoose';
import User from './backend/model/User.js';
import Wallet from './backend/model/Wallet.js';
import Order from './backend/model/Order.js';

async function checkWallet() {
  try {
    await mongoose.connect('mongodb+srv://kuremedi370_DB:Lucent%409711@cluster0.7zr1icl.mongodb.net/kuremedi?appName=Cluster0');
    console.log('Connected to DB');

    const user = await User.findOne({ email: 'ankurkushwaha809@gmail.com' });
    if (!user) {
      console.log('User not found');
      return;
    }

    const wallet = await Wallet.findOne({ user: user._id });
    if (!wallet) {
      console.log('Wallet not found');
      return;
    }

    console.log('Wallet Balance:', wallet.balance);
    console.log('Transactions:');
    wallet.transactions.slice(-20).forEach(t => {
      console.log(`- ${t.type}: ₹${t.amount} (${t.description}) for Order ${t.order || 'N/A'} on ${t.createdAt}`);
    });

    const orders = await Order.find({ user: user._id }).sort({ createdAt: -1 }).limit(5);
    console.log('Recent Orders:');
    orders.forEach(o => {
      console.log(`- Order ${o._id}: Total ₹${o.totalAmount}, Status ${o.status}`);
      console.log(`  > Wallet Paid: ₹${o.walletAmount}, Online Paid: ₹${o.razorpayAmount}`);
      console.log(`  > Razorpay Payment ID: ${o.razorpayPaymentId || 'N/A'}`);
      console.log(`  > Wallet Refunded (Field): ₹${o.walletAmountRefunded || 0}`);
      console.log(`  > Items:`);
      o.items.forEach(i => {
        console.log(`    * ${i.productName}: ₹${i.lineTotal}, Status: ${i.status}, Cancelled: ${i.isCancelled}`);
      });
    });

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

checkWallet();
