import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '..', '.env') });

async function findProduct() {
  await mongoose.connect(process.env.MONGO_URI);
  const Product = mongoose.model('Product', new mongoose.Schema({ productName: String, stockQuantity: Number, isActive: Boolean }));
  const p = await Product.findOne({ stockQuantity: { $gt: 10 }, isActive: true });
  console.log(JSON.stringify(p));
  await mongoose.disconnect();
}

findProduct().catch(console.error);
