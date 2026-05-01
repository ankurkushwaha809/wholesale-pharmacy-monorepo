import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../model/User.js';
import Agent from '../model/Agent.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

async function ensureTester() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error('MONGO_URI not found in .env');
    }
    
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    const phone = '9999999999';
    let user = await User.findOne({ phone });

    if (!user) {
      user = await User.create({
        name: 'Play Store Tester',
        phone,
        role: 'agent',
        kyc: 'APPROVED',
        isVerified: true,
      });
      console.log('User created:', user._id);
    } else {
      user.role = 'agent';
      user.kyc = 'APPROVED';
      user.isVerified = true;
      await user.save();
      console.log('User updated:', user._id);
    }

    let agent = await Agent.findOne({ user: user._id });
    if (!agent) {
      agent = await Agent.create({
        user: user._id,
        name: 'Play Store Tester',
        phone,
        status: 'Active',
        kycStatus: 'APPROVED',
      });
      console.log('Agent profile created:', agent._id);
    } else {
      agent.name = 'Play Store Tester';
      agent.status = 'Active';
      agent.kycStatus = 'APPROVED';
      await agent.save();
      console.log('Agent profile updated:', agent._id);
    }

    console.log('Play Store tester setup complete.');
    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
}

ensureTester();
