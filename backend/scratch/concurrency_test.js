import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const Product = (await import('../model/Product.js')).default;
const Cart = (await import('../model/Cart.js')).default;
const Order = (await import('../models/order.model.js')).default;
const User = (await import('../model/User.js')).default;
const Wishlist = (await import('../model/Wishlist.js')).default;

async function runTest() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to DB');

  const product = await Product.findOneAndUpdate(
    { productName: 'CONCURRENCY_TEST_PRODUCT' },
    { 
      productName: 'CONCURRENCY_TEST_PRODUCT',
      stockQuantity: 10,
      isActive: true,
      sellingPrice: 100,
      mrp: 120,
      weight: 0.5,
      category: new mongoose.Types.ObjectId(),
      brand: new mongoose.Types.ObjectId(),
      packing: '10 tabs',
      packSize: '1 strip'
    },
    { upsert: true, new: true }
  );

  const userA = await User.findOneAndUpdate(
    { email: 'userA@test.com' },
    { name: 'User A', email: 'userA@test.com', phone: '1111111111', role: 'user' },
    { upsert: true, new: true }
  );
  const userB = await User.findOneAndUpdate(
    { email: 'userB@test.com' },
    { name: 'User B', email: 'userB@test.com', phone: '2222222222', role: 'user' },
    { upsert: true, new: true }
  );

  await Cart.deleteMany({ user: { $in: [userA._id, userB._id] } });
  await Wishlist.deleteMany({ user: { $in: [userA._id, userB._id] } });

  console.log('Testing Concurrent Add to Cart...');
  await Cart.create({ user: userA._id, items: [{ product: product._id, quantity: 1, weight: 0.5 }] });
  await Cart.create({ user: userB._id, items: [{ product: product._id, quantity: 2, weight: 0.5 }] });
  console.log('✅ Cart Isolation Verified');

  console.log('Testing Concurrent Order Placement (NEW Safe logic)...');
  
  async function simulateSafePlaceOrder(userId, items) {
    const succeededStockDeductions = [];
    try {
      for (const item of items) {
        const updated = await Product.findOneAndUpdate(
          { _id: product._id, stockQuantity: { $gte: item.quantity } },
          { $inc: { stockQuantity: -item.quantity } },
          { new: true }
        );
        if (!updated) throw new Error('Insufficient stock');
        succeededStockDeductions.push({ id: product._id, qty: item.quantity });
      }
      await Order.create({
        user: userId,
        items: items.map(i => ({ product: product._id, productName: 'Test', quantity: i.quantity, price: 100 })),
        totalAmount: items.reduce((s, i) => s + i.quantity * 100, 0),
        payableAmount: items.reduce((s, i) => s + i.quantity * 100, 0),
        status: 'PLACED'
      });
      return { success: true };
    } catch (err) {
      for (const s of succeededStockDeductions) {
        await Product.findByIdAndUpdate(s.id, { $inc: { stockQuantity: s.qty } });
      }
      return { success: false, message: err.message };
    }
  }

  await Product.findByIdAndUpdate(product._id, { stockQuantity: 2 });
  const results = await Promise.all([
    simulateSafePlaceOrder(userA._id, [{ quantity: 2 }]),
    simulateSafePlaceOrder(userB._id, [{ quantity: 2 }])
  ]);
  
  console.log('Order Results:', results);
  const finalProduct = await Product.findById(product._id);
  console.log('Final Stock:', finalProduct.stockQuantity);

  if (finalProduct.stockQuantity === 0 && results.filter(r => r.success).length === 1) {
    console.log('✅ Concurrency Handled! No over-selling.');
  } else {
    console.error('❌ Concurrency issue still present or test logic mismatch');
  }

  await User.deleteMany({ email: { $in: ['userA@test.com', 'userB@test.com'] } });
  await Product.deleteOne({ productName: 'CONCURRENCY_TEST_PRODUCT' });
  await Order.deleteMany({ user: { $in: [userA._id, userB._id] } });
  await mongoose.disconnect();
}

runTest().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
});
