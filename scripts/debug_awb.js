import mongoose from "mongoose";
import dotenv from "dotenv";
import { generateAWB } from "../backend/services/shiprocket.service.js";

dotenv.config({ path: "./backend/.env" });

async function debugAwb() {
  const shipmentId = "1333069178";
  console.log(`Attempting AWB generation for Shipment ID: ${shipmentId}...`);

  try {
    const res = await generateAWB(shipmentId);
    console.log("SHIPROCKET_RESPONSE:", JSON.stringify(res, null, 2));
  } catch (err) {
    console.error("SHIPROCKET_ERROR:", err.message);
    if (err.shiprocket) {
      console.error("FULL_SR_ERROR:", JSON.stringify(err.shiprocket, null, 2));
    }
  }
  process.exit(0);
}

debugAwb();
