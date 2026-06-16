const http = require('http');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

const Product = require('../models/Product');
const User = require('../models/User');

dotenv.config();

const PORT = process.env.PORT || 5050;
const API_BASE_URL = process.env.API_BASE_URL || `http://localhost:${PORT}`;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ai-marketing-workflow';

const requestJson = (path, options = {}) => new Promise((resolve, reject) => {
  const url = new URL(path, API_BASE_URL);
  const body = options.body ? JSON.stringify(options.body) : null;

  const req = http.request(
    url,
    {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}),
      },
    },
    (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        let parsed = null;

        try {
          parsed = data ? JSON.parse(data) : null;
        } catch (error) {
          reject(new Error(`Invalid JSON from ${path}: ${data}`));
          return;
        }

        const expectedStatus = options.expectedStatus || 200;
        if (res.statusCode !== expectedStatus) {
          reject(new Error(`${options.method || 'GET'} ${path} expected ${expectedStatus}, received ${res.statusCode}: ${data}`));
          return;
        }

        resolve(parsed);
      });
    }
  );

  req.on('error', reject);

  if (body) {
    req.write(body);
  }

  req.end();
});

const assertField = (value, label) => {
  if (!value) {
    throw new Error(`Expected ${label} to be present.`);
  }
};

const seedSmokeRecords = async () => {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });

  const user = await User.findOneAndUpdate(
    { email: 'storefront.smoke@example.com' },
    {
      firstName: 'Smoke',
      lastName: 'Buyer',
      name: 'Smoke Buyer',
      email: 'storefront.smoke@example.com',
      phone: '+15550409999',
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
      runValidators: true,
    }
  );

  const product = await Product.findOneAndUpdate(
    { sku: 'WF2-SMOKE-001' },
    {
      name: 'Workflow 2 Smoke Product',
      sku: 'WF2-SMOKE-001',
      category: 'Electronics',
      stock: 5,
      price: 10,
      description: 'Smoke test product for storefront checkout.',
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
      runValidators: true,
    }
  );

  await mongoose.disconnect();

  return {
    userId: user._id.toString(),
    productId: product._id.toString(),
  };
};

const run = async () => {
  console.log(`Testing storefront API at ${API_BASE_URL}`);
  const { userId, productId } = await seedSmokeRecords();

  const health = await requestJson('/api/storefront/health');
  assertField(health.success === true, 'storefront health success');
  assertField(health.workflow === 2, 'storefront workflow id');
  console.log('PASS storefront health');

  const products = await requestJson('/api/storefront/products?search=WF2-SMOKE-001');
  if (!Array.isArray(products.data) || products.data.length !== 1) {
    throw new Error('Expected storefront product search to return one smoke product.');
  }
  console.log('PASS storefront product list');

  const detail = await requestJson(`/api/storefront/products/${productId}`);
  assertField(detail.data && detail.data.sku === 'WF2-SMOKE-001', 'storefront product detail');
  console.log('PASS storefront product detail');

  const checkout = await requestJson('/api/storefront/checkout', {
    method: 'POST',
    expectedStatus: 201,
    body: {
      userId,
      items: [{ productId, quantity: 2 }],
    },
  });
  assertField(checkout.data.order && checkout.data.order._id, 'checkout order id');
  assertField(checkout.data.allocations[0].warehouseCode === 'WH-NORTH', 'warehouse allocation');
  assertField(checkout.data.inventory[0].remainingStock === 3, 'remaining stock');
  console.log('PASS storefront checkout');

  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const updatedProduct = await Product.findById(productId).lean();
  await mongoose.disconnect();
  if (updatedProduct.stock !== 3) {
    throw new Error(`Expected product stock to be 3 after checkout, received ${updatedProduct.stock}.`);
  }
  console.log('PASS stock decrement persisted');

  const conflict = await requestJson('/api/storefront/checkout', {
    method: 'POST',
    expectedStatus: 409,
    body: {
      userId,
      items: [{ productId, quantity: 99 }],
    },
  });
  assertField(conflict.unavailableItems && conflict.unavailableItems.length === 1, 'stock conflict details');
  console.log('PASS insufficient stock conflict');

  console.log('All storefront API smoke tests passed.');
};

run().catch(async (error) => {
  console.error(`FAIL ${error.message}`);

  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  process.exit(1);
});
