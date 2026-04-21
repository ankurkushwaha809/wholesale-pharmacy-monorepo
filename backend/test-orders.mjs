import Order from './models/order.model.js';
import db from './config/db.js';

try {
  await db();
  const count = await Order.countDocuments({});
  console.log('Total orders in DB:', count);
  
  if (count > 0) {
    const sample = await Order.findOne({}).limit(1);
    console.log('\nSample order structure:');
    console.log('Has items:', Array.isArray(sample?.items), 'Count:', sample?.items?.length ?? 0);
    console.log('Has cartItems:', Array.isArray(sample?.cartItems), 'Count:', sample?.cartItems?.length ?? 0);
    console.log('Order status:', sample?.status);
    console.log('Order user:', sample?.user);
    
    if (sample?.items?.length > 0) {
      console.log('\nFirst item in items:', JSON.stringify(sample.items[0], null, 2).substring(0, 300));
    }
    if (sample?.cartItems?.length > 0) {
      console.log('\nFirst cartItem:', JSON.stringify(sample.cartItems[0], null, 2).substring(0, 300));
    }
  }
  process.exit(0);
} catch (e) {
  console.error('Error:', e.message);
  process.exit(1);
}
