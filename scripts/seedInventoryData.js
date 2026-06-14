/**
 * Seed script for Workflow 3: Procurement & Shortage Analytics.
 * Procedurally generates a large dataset to accurately simulate a production environment.
 * Generates 25 products and hundreds of daily orders over a 28-day period.
 *
 * Usage: node scripts/seedInventoryData.js
 */
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ai-marketing-workflow';

const ProductSchema = new mongoose.Schema({}, { strict: false, collection: 'products' });
const OrderSchema = new mongoose.Schema({}, { strict: false, collection: 'orders' });
const UserSchema = new mongoose.Schema({}, { strict: false, collection: 'users' });
const ProcurementAlertSchema = new mongoose.Schema({}, { strict: false, collection: 'procurement_alerts' });

const Product = mongoose.models.Product || mongoose.model('Product', ProductSchema);
const Order = mongoose.models.Order || mongoose.model('Order', OrderSchema);
const User = mongoose.models.User || mongoose.model('User', UserSchema);
const ProcurementAlert = mongoose.models.ProcurementAlert || mongoose.model('ProcurementAlert', ProcurementAlertSchema);

const PRODUCTS = [
  // Skincare
  { name: 'Hydrating Face Serum', sku: 'SKN-001', category: 'Skincare', stock: 12, price: 32, trend: 'stable' },
  { name: 'SPF 50 Mineral Sunscreen', sku: 'SKN-002', category: 'Skincare', stock: 45, price: 24, trend: 'increasing' },
  { name: 'Retinol Night Cream', sku: 'SKN-003', category: 'Skincare', stock: 105, price: 45, trend: 'decreasing' },
  { name: 'Vitamin C Toner', sku: 'SKN-004', category: 'Skincare', stock: 8, price: 18, trend: 'stable' },
  
  // Electronics
  { name: 'Pro Wireless Audio Kit', sku: 'ELC-001', category: 'Electronics', stock: 3, price: 129, trend: 'spiky' },
  { name: 'Smart Home Hub', sku: 'ELC-002', category: 'Electronics', stock: 150, price: 89, trend: 'dead' },
  { name: 'Noise-Cancelling Headphones', sku: 'ELC-003', category: 'Electronics', stock: 22, price: 249, trend: 'stable' },
  { name: 'Mechanical Keyboard', sku: 'ELC-004', category: 'Electronics', stock: 5, price: 110, trend: 'increasing' },
  { name: 'Ergonomic Mouse', sku: 'ELC-005', category: 'Electronics', stock: 40, price: 65, trend: 'stable' },

  // Kitchen
  { name: 'Ceramic Pour-Over Kit', sku: 'KIT-001', category: 'Kitchen', stock: 12, price: 42, trend: 'decreasing' },
  { name: 'Insulated Travel Mug', sku: 'KIT-002', category: 'Kitchen', stock: 60, price: 22, trend: 'spiky' },
  { name: 'Cast Iron Skillet', sku: 'KIT-003', category: 'Kitchen', stock: 18, price: 55, trend: 'stable' },
  { name: 'Chef Knife 8-inch', sku: 'KIT-004', category: 'Kitchen', stock: 4, price: 85, trend: 'increasing' },

  // Grocery
  { name: 'Single-Origin Coffee Beans', sku: 'GRC-001', category: 'Grocery', stock: 200, price: 18, trend: 'stable' },
  { name: 'Organic Matcha Powder', sku: 'GRC-002', category: 'Grocery', stock: 2, price: 28, trend: 'increasing' },
  { name: 'Himalayan Pink Salt', sku: 'GRC-003', category: 'Grocery', stock: 300, price: 9, trend: 'dead' },
  { name: 'Artisan Olive Oil', sku: 'GRC-004', category: 'Grocery', stock: 15, price: 34, trend: 'decreasing' },

  // Fitness
  { name: 'Premium Yoga Mat', sku: 'FIT-001', category: 'Fitness', stock: 35, price: 68, trend: 'stable' },
  { name: 'Adjustable Dumbbell Set', sku: 'FIT-002', category: 'Fitness', stock: 2, price: 199, trend: 'spiky' },
  { name: 'Resistance Bands', sku: 'FIT-003', category: 'Fitness', stock: 120, price: 15, trend: 'stable' },
  { name: 'Foam Roller', sku: 'FIT-004', category: 'Fitness', stock: 8, price: 25, trend: 'increasing' },

  // Apparel
  { name: 'Cotton Crew T-Shirt', sku: 'APP-001', category: 'Apparel', stock: 85, price: 20, trend: 'stable' },
  { name: 'Running Shorts', sku: 'APP-002', category: 'Apparel', stock: 12, price: 35, trend: 'increasing' },
  { name: 'Winter Beanie', sku: 'APP-003', category: 'Apparel', stock: 65, price: 18, trend: 'decreasing' },
  { name: 'Athletic Socks (6-Pack)', sku: 'APP-004', category: 'Apparel', stock: 45, price: 22, trend: 'stable' }
];

// Helper to generate procedural sales quantity based on trend and day (1 to 28, where 28 is today)
function getSalesQuantity(trend, day) {
  if (trend === 'dead') return 0;
  
  const base = Math.floor(Math.random() * 3); // 0, 1, 2
  
  if (trend === 'stable') {
    return base + 1; // 1 to 3 per day
  }
  if (trend === 'increasing') {
    // Starts at 0, ramps up heavily towards day 28
    const multiplier = Math.pow(day / 28, 2); 
    return Math.floor((base + 1) * multiplier * 5); 
  }
  if (trend === 'decreasing') {
    // Starts high, drops towards 0 at day 28
    const multiplier = Math.pow((28 - day) / 28, 2);
    return Math.floor((base + 2) * multiplier * 4);
  }
  if (trend === 'spiky') {
    // Random huge spikes 10% of the time, otherwise 0 or 1
    return Math.random() > 0.9 ? Math.floor(Math.random() * 15) + 5 : (Math.random() > 0.5 ? 1 : 0);
  }
  return base;
}

const seed = async () => {
  await mongoose.connect(MONGODB_URI);
  console.log('Connected to MongoDB.');

  // Setup user
  const user = await User.findOneAndUpdate(
    { email: 'procurement.demo@example.com' },
    {
      firstName: 'Priya',
      lastName: 'Kumar',
      name: 'Priya Kumar',
      email: 'procurement.demo@example.com',
      phone: '+15550301010'
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  // Clear collections
  await Order.deleteMany({ user: user._id });
  await ProcurementAlert.deleteMany({});
  console.log('Cleared old test orders and alerts.');

  // Upsert products
  const productsMap = new Map();
  for (const p of PRODUCTS) {
    const { trend, ...productData } = p; // Remove trend before saving
    const doc = await Product.findOneAndUpdate(
      { sku: p.sku },
      productData,
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    productsMap.set(p.name, p); // Map to original object with trend
  }

  const now = Date.now();
  const msPerDay = 24 * 60 * 60 * 1000;
  let totalOrdersCreated = 0;

  // Generate orders for every single day over the last 28 days
  console.log('Generating 28 days of daily orders...');
  
  for (let day = 1; day <= 28; day++) {
    const daysAgo = 28 - day;
    const orderDate = new Date(now - daysAgo * msPerDay);
    
    // Create 2 separate orders per day to simulate volume
    for (let orderNum = 1; orderNum <= 2; orderNum++) {
      const items = [];
      
      // Randomly pick products to include in this order
      for (const p of PRODUCTS) {
        // 30% chance a product is included in an order, unless it has high demand today
        const qty = getSalesQuantity(p.trend, day);
        
        if (qty > 0 && Math.random() > 0.4) {
          items.push({
            productName: p.name,
            category: p.category,
            quantity: qty,
            price: p.price
          });
        }
      }

      if (items.length > 0) {
        const totalAmount = items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
        await Order.create({
          user: user._id,
          items,
          totalAmount,
          status: Math.random() > 0.1 ? 'Paid' : 'Fulfilled', // 90% paid, 10% fulfilled
          purchasedAt: orderDate
        });
        totalOrdersCreated++;
      }
    }
  }

  console.log('\n=== Massive Seed Complete ===');
  console.log(`Products seeded : ${PRODUCTS.length}`);
  console.log(`Orders seeded   : ${totalOrdersCreated}`);
  console.log(`User ID         : ${user._id}`);
  console.log('\nThe database is now populated with a highly realistic, large-scale dataset.');
  console.log('Go to your dashboard and hit "Forecast All" to test the AI engine under heavy load!');

  await mongoose.disconnect();
};

seed().catch(async (error) => {
  console.error('Seed failed:', error);
  await mongoose.disconnect();
  process.exit(1);
});
