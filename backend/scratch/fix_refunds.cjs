const mongoose = require('mongoose');
require('dotenv').config();

async function fixRefunds() {
  try {
    await mongoose.connect(process.env.MONGO_URI, { dbName: 'kuremedi' });
    console.log("Connected to DB");

    const orders = await mongoose.connection.db.collection('orders').find({
      createdAt: { $gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      'items.isCancelled': true
    }).toArray();

    console.log(`Found ${orders.length} recently cancelled orders to audit.`);

    for (const o of orders) {
      const wallet = await mongoose.connection.db.collection('wallets').findOne({ user: o.user });
      
      const hasRefund = wallet?.transactions?.some(t => 
        t.type === 'CREDIT' && 
        (String(t.order) === String(o._id) || String(t.description).includes(o.orderId || ""))
      );

      if (!hasRefund) {
        const cancelledItems = o.items.filter(i => i.isCancelled);
        const totalRefundNeeded = cancelledItems.reduce((sum, i) => sum + (Number(i.lineTotal) || 0), 0);

        if (totalRefundNeeded > 0) {
          console.log(`Processing refund for Order ${o.orderId || o._id}: Amount ₹${totalRefundNeeded}`);
          
          const currentBalance = Number(wallet?.balance || 0);
          const newBalance = Math.round((currentBalance + totalRefundNeeded) * 100) / 100;

          await mongoose.connection.db.collection('wallets').updateOne(
            { user: o.user },
            { 
              $set: { balance: newBalance },
              $push: { 
                transactions: { 
                  amount: totalRefundNeeded,
                  type: 'CREDIT',
                  description: `Manual reconciliation for Order ${o.orderId || o._id}`,
                  order: o._id,
                  balanceAfter: newBalance,
                  createdAt: new Date()
                } 
              } 
            },
            { upsert: true }
          );
          console.log(`SUCCESS: Credited ₹${totalRefundNeeded} to User ${o.user}`);
        }
      } else {
        console.log(`Order ${o.orderId || o._id} already has a refund record.`);
      }
    }

    console.log("Reconciliation complete.");
    process.exit(0);
  } catch (err) {
    console.error("FAILED:", err);
    process.exit(1);
  }
}

fixRefunds();
