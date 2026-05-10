import mongoose from "mongoose";
import dotenv from "dotenv";
import Order from "../backend/models/order.model.js";
import { cancelShiprocketOrders } from "../backend/services/shiprocket.service.js";

dotenv.config({ path: "./backend/.env" });

async function recoverShiprocketFunds() {
  try {
    await mongoose.connect(process.env.MONGO_URI, { dbName: process.env.MONGO_DB_NAME });
    console.log("Connected to MongoDB...");

    // Find orders that are CANCELLED locally but NOT successfully cancelled on Shiprocket
    // and they had a shipment generated (shiprocketOrderId exists)
    const ordersToSync = await Order.find({
      status: "CANCELLED",
      shiprocketOrderId: { $ne: null },
      shiprocketCancelStatus: { $ne: "success" }
    });

    console.log(`Found ${ordersToSync.length} orders to sync with Shiprocket.`);

    for (const order of ordersToSync) {
      console.log(`Syncing Order ${order.orderId} (SR Order: ${order.shiprocketOrderId})...`);
      try {
        const res = await cancelShiprocketOrders([order.shiprocketOrderId]);
        if (res?.status === 200 || res?.status_code === 200 || res?.success) {
          order.shiprocketCancelStatus = "success";
          console.log(`✅ Success for ${order.orderId}: ${res.message || "Shipment cancelled"}`);
        } else {
          order.shiprocketCancelStatus = "failed";
          order.shiprocketCancelError = res?.message || "Shiprocket refused cancellation";
          console.log(`❌ Failed for ${order.orderId}: ${order.shiprocketCancelError}`);
        }
        await order.save();
      } catch (err) {
        console.error(`💥 Error for ${order.orderId}:`, err.message);
      }
    }

    console.log("Recovery process finished.");
    process.exit(0);
  } catch (err) {
    console.error("Fatal error:", err);
    process.exit(1);
  }
}

recoverShiprocketFunds();
