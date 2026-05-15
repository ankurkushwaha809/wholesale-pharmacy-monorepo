const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Wallet = require('../model/Wallet').default;
const Recharge = require('../model/Recharge').default;

async function scanFinancials() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const target1 = 1.03;
        const target2 = 3.40;

        console.log('--- SCANNING WALLET TRANSACTIONS ---');
        const wallets = await Wallet.find({
            'transactions.amount': { $in: [target1, target2] }
        }).lean();
        
        wallets.forEach(w => {
            w.transactions.forEach(tx => {
                if (tx.amount === target1 || tx.amount === target2) {
                    console.log(`Found Match in Wallet of User: ${w.user} | Amount: ${tx.amount} | Desc: ${tx.description}`);
                }
            });
        });

        console.log('\n--- SCANNING RECHARGES ---');
        const recharges = await Recharge.find({
            amount: { $in: [target1, target2] }
        }).lean();
        
        recharges.forEach(r => {
            console.log(`Found Match in Recharge: ${r._id} | Amount: ${r.amount} | Status: ${r.status}`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

scanFinancials();
