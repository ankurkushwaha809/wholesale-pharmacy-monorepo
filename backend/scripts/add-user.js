import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../model/User.js";

dotenv.config();

const [name, phone, email, password] = process.argv.slice(2);

if (!name || !phone || !email || !password) {
  console.error(
    "Usage: node scripts/add-user.js <name> <phone> <email> <password>",
  );
  process.exit(1);
}

const normalizedEmail = String(email).trim().toLowerCase();
const normalizedPhone = String(phone).trim();

async function main() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is not set");
    }

    const options = {};
    if (process.env.MONGO_DB_NAME) {
      options.dbName = process.env.MONGO_DB_NAME;
    }

    await mongoose.connect(process.env.MONGO_URI, options);

    const hashedPassword = await bcrypt.hash(String(password), 10);

    const payload = {
      name: String(name).trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      password: hashedPassword,
      role: "user",
      kyc: "BLANK",
    };

    const existing = await User.findOne({
      $or: [{ email: normalizedEmail }, { phone: normalizedPhone }],
    });

    if (existing) {
      existing.name = payload.name;
      existing.email = payload.email;
      existing.phone = payload.phone;
      existing.password = payload.password;
      existing.role = payload.role;
      existing.kyc = payload.kyc;
      await existing.save();
      console.log(`Updated existing user: ${existing._id}`);
    } else {
      const created = await User.create(payload);
      console.log(`Created user: ${created._id}`);
    }
  } catch (error) {
    console.error("Failed to add user:", error.message || error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

main();
