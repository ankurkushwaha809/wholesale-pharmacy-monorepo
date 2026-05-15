const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Wallet = require('../model/Wallet').default;

async function scanTodayWallet() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        const today = new Date('2026-05-15');
        today.setHours(0,0,0,0);

        console.log(`--- SCANNING WALLET TRANSACTIONS FOR TODAY (${today.toDateString()}) ---`);
        const wallets = await Wallet.find({
            'transactions.createdAt': { $gte: today }
        }).lean();
        
        console.log(`Found ${wallets.length} active wallets today.`);

        wallets.forEach(w => {
            w.transactions.forEach(tx => {
                if (new Date(tx.createdAt) >= today) {
                    console.log(`User: ${w.user} | Amt: ₹${tx.amount} | Type: ${tx.type} | Desc: ${tx.description} | Date: ${tx.createdAt}`);
                }
            });
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

scanTodayWallet();
