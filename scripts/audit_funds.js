import mongoose from "mongoose";
import dotenv from "dotenv";
import Order from "../backend/models/order.model.js";

dotenv.config({ path: "./backend/.env" });

async function auditFunds() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error("MONGO_URI not found in environment.");
    process.exit(1);
  }

  await mongoose.connect(uri, { dbName: process.env.MONGO_DB_NAME || "kuremedi" });
  console.log("Connected to MongoDB...");

  const orders = await Order.find({
    status: "CANCELLED",
    shiprocketShipmentId: { $exists: true, $ne: "" }
  }).select("orderId shiprocketOrderId shiprocketShipmentId shiprocketAwb shiprocketCancelStatus shiprocketChargeAmount status");

  console.log(`Found ${orders.length} cancelled orders with Shiprocket references.`);
  console.log(JSON.stringify(orders, null, 2));

  process.exit(0);
}

auditFunds();
