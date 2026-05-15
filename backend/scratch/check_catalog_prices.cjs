const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const Product = require('../model/Product').default;

async function checkCatalog() {
    try {
        await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME || 'kuremedi' });
        
        console.log('--- SEARCHING CATALOG FOR PRICES NEAR 3.40 or 1.70 ---');
        const products = await Product.find({
            $or: [
                { sellingPrice: { $gte: 3.30, $lte: 3.50 } },
                { sellingPrice: { $gte: 1.60, $lte: 1.80 } }
            ]
        }).lean();

        if (products.length === 0) {
            console.log('No products found with these prices.');
        }

        products.forEach(p => {
            console.log(`Product: ${p.productName} | Price: ₹${p.sellingPrice}`);
        });

    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.connection.close();
    }
}

checkCatalog();
