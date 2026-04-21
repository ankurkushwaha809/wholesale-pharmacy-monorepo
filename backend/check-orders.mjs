import Order from './models/order.model.js';
import db from './config/db.js';

await db();

try {
  const total = await Order.countDocuments({});
  console.log('Total orders:', total);
  
  const sample = await Order.findOne({}).select('_id user items cartItems status').lean();
  if (sample) {
    console.log('\nSample order:');
    console.log('- ID:', sample._id);
    console.log('- User:', sample.user);
    console.log('- Status:', sample.status);
    console.log('- items:', sample.items?.length || 0);
    console.log('- cartItems:', sample.cartItems?.length || 0);
  } else {
    console.log('No orders found');
  }
} catch (e) {
  console.error(e);
}

process.exit(0);
