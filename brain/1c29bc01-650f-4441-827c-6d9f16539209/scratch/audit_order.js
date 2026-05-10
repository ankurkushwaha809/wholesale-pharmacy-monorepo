const mongoose = require('mongoose');
require('dotenv').config();

async function run() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: 'kuremedi' });
        console.log('Connected to DB');

        const o = await mongoose.connection.db.collection('orders').findOne({ 
            $or: [ 
                { orderId: /42522945/ }, 
                { 'items.productName': /Doxycycline/i } 
            ] 
        });

        if (!o) {
            console.log('Order not found');
            process.exit(0);
        }

        const w = await mongoose.connection.db.collection('wallets').findOne({ user: o.user });

        console.log(JSON.stringify({ 
            order: { 
                id: o._id, 
                orderId: o.orderId,
                status: o.status, 
                paymentStatus: o.paymentStatus, 
                refundAmount: o.refundAmount, 
                walletRefunded: o.walletRefunded, 
                items: o.items.map(i => ({ name: i.productName, status: i.status, isCancelled: i.isCancelled, lineTotal: i.lineTotal })) 
            }, 
            wallet: { 
                balance: w?.balance, 
                transactionsCount: w?.transactions?.length,
                lastTx: w?.transactions?.slice(-2) 
            } 
        }, null, 2));

        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

run();
