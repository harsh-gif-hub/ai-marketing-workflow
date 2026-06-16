const dotenv = require('dotenv');
const mongoose = require('mongoose');

const Product = require('../models/Product');
const User = require('../models/User');

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ai-marketing-workflow';

const PRODUCTS = [
  {
    name: 'Mechanical Keyboard',
    sku: 'ELC-004',
    category: 'Electronics',
    stock: 12,
    price: 110,
    description: 'Tactile wired keyboard with hot-swappable switches and a compact desk footprint.',
    imageUrl: '',
  },
  {
    name: 'Insulated Travel Mug',
    sku: 'KIT-002',
    category: 'Kitchen',
    stock: 24,
    price: 22,
    description: 'Leak-resistant stainless mug that keeps coffee hot through the morning commute.',
    imageUrl: '',
  },
  {
    name: 'Hydrating Face Serum',
    sku: 'SKN-001',
    category: 'Skincare',
    stock: 16,
    price: 32,
    description: 'Lightweight serum with hyaluronic acid for daily hydration routines.',
    imageUrl: '',
  },
  {
    name: 'Cotton Crew T-Shirt',
    sku: 'APP-001',
    category: 'Apparel',
    stock: 30,
    price: 20,
    description: 'Soft midweight cotton tee with a clean everyday fit.',
    imageUrl: '',
  },
];

async function seed() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

  const user = await User.findOneAndUpdate(
    { email: 'storefront.demo@example.com' },
    {
      firstName: 'Storefront',
      lastName: 'Demo',
      name: 'Storefront Demo',
      email: 'storefront.demo@example.com',
      phone: '+15550401010',
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
      runValidators: true,
    }
  );

  const products = [];
  for (const product of PRODUCTS) {
    const saved = await Product.findOneAndUpdate(
      { sku: product.sku },
      product,
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      }
    );
    products.push(saved);
  }

  console.log(JSON.stringify({
    userId: user._id,
    products: products.map((product) => ({
      productId: product._id,
      sku: product.sku,
      stock: product.stock,
    })),
  }, null, 2));

  await mongoose.disconnect();
}

seed().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
