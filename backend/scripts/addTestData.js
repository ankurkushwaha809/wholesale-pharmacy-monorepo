import mongoose from "mongoose";
import dotenv from "dotenv";
import Otp from "../model/Otp.js";
import User from "../model/User.js";

dotenv.config();

const TEST_PHONE = "+91 9999999999";
const TEST_OTP = "123456";

const connectDB = async () => {
  try {
    const options = {
      serverSelectionTimeoutMS: Number(
        process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS || 10000,
      ),
    };

    if (process.env.MONGO_DB_NAME) {
      options.dbName = process.env.MONGO_DB_NAME;
    }

    await mongoose.connect(process.env.MONGO_URI, options);
    console.log("✅ MongoDB connected");
  } catch (error) {
    console.error("❌ MongoDB connection failed:", error.message);
    process.exit(1);
  }
};

const addTestData = async () => {
  try {
    // Check if test OTP already exists
    const existingOtp = await Otp.findOne({ phone: TEST_PHONE });
    if (existingOtp) {
      console.log("⚠️  Test OTP already exists, updating...");
      existingOtp.otp = TEST_OTP;
      existingOtp.expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours for testing
      await existingOtp.save();
      console.log("✅ Test OTP updated successfully");
    } else {
      // Create new test OTP (set to expire in 24 hours for testing)
      const newOtp = new Otp({
        phone: TEST_PHONE,
        otp: TEST_OTP,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours for testing
      });
      await newOtp.save();
      console.log("✅ Test OTP created successfully");
    }

    // Check if test user exists
    const existingUser = await User.findOne({ phone: TEST_PHONE });
    if (existingUser) {
      console.log("ℹ️  Test user already exists with phone:", TEST_PHONE);
    } else {
      console.log(
        "ℹ️  Test user not yet created. Will be created on first OTP verification.",
      );
    }

    console.log("\n📋 Test Credentials for PlayStore Testing:");
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
    console.log(`📱 Phone Number: ${TEST_PHONE}`);
    console.log(`🔐 OTP: ${TEST_OTP}`);
    console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
  } catch (error) {
    console.error("❌ Error adding test data:", error.message);
    process.exit(1);
  }
};

const main = async () => {
  await connectDB();
  await addTestData();
  await mongoose.connection.close();
  console.log("✅ Database connection closed");
  process.exit(0);
};

main();
