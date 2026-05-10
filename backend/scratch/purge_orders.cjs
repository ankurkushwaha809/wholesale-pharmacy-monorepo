const mongoose = require('mongoose');
require('dotenv').config();

async function purgeOrders() {
  try {
    await mongoose.connect(process.env.MONGO_URI, { dbName: 'kuremedi' });
    console.log("Connected to DB");

    const result = await mongoose.connection.db.collection('orders').deleteMany({});
    console.log(`SUCCESS: Deleted ${result.deletedCount} orders from the database.`);
    
    process.exit(0);
  } catch (err) {
    console.error("FAILED:", err);
    process.exit(1);
  }
}

purgeOrders();
