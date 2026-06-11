const http = require('http');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

const Order = require('../models/Order');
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

        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(`${options.method || 'GET'} ${path} failed with ${res.statusCode}: ${data}`));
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

const createDemoRecords = async () => {
  await mongoose.connect(MONGODB_URI);

  const user = await User.findOneAndUpdate(
    { email: 'backend.test@example.com' },
    {
      firstName: 'Ava',
      lastName: 'Patel',
      email: 'backend.test@example.com',
      phone: '+15550102020',
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
    }
  );

  const order = await Order.create({
    user: user._id,
    items: [
      {
        productName: 'Ceramic Pour-Over Coffee Kit',
        category: 'Kitchen',
        quantity: 1,
        price: 42,
      },
      {
        productName: 'Single-Origin Coffee Beans',
        category: 'Grocery',
        quantity: 2,
        price: 18,
      },
    ],
    totalAmount: 78,
    status: 'Paid',
    purchasedAt: new Date(),
  });

  await mongoose.disconnect();

  return {
    userId: user._id.toString(),
    orderId: order._id.toString(),
  };
};

const assertField = (value, label) => {
  if (!value) {
    throw new Error(`Expected ${label} to be present.`);
  }
};

const run = async () => {
  console.log(`Testing backend at ${API_BASE_URL}`);

  const health = await requestJson('/api/health');
  assertField(health.status === 'ok', 'health status');
  console.log('PASS health check');

  const { userId, orderId } = await createDemoRecords();
  console.log(`PASS seeded demo records: userId=${userId}, orderId=${orderId}`);

  const crossSell = await requestJson('/api/marketing/generate/cross-sell', {
    method: 'POST',
    body: { userId, orderId },
  });
  assertField(crossSell._id, 'cross-sell campaign id');
  assertField(crossSell.generatedSubjectLine, 'cross-sell subject');
  assertField(crossSell.generatedBodyContent, 'cross-sell body');
  console.log(`PASS cross-sell campaign: ${crossSell._id}`);

  const abandonment = await requestJson('/api/marketing/generate/abandonment', {
    method: 'POST',
    body: {
      userId,
      cart: {
        items: [
          {
            productName: 'Insulated Travel Mug',
            quantity: 1,
            price: 22,
          },
        ],
        totalAmount: 22,
      },
    },
  });
  assertField(abandonment._id, 'abandonment campaign id');
  assertField(abandonment.generatedBodyContent, 'abandonment body');
  console.log(`PASS abandonment campaign: ${abandonment._id}`);

  const campaigns = await requestJson('/api/marketing/campaigns');
  if (!Array.isArray(campaigns) || campaigns.length === 0) {
    throw new Error('Expected campaigns endpoint to return at least one campaign.');
  }
  console.log(`PASS fetched campaigns: ${campaigns.length}`);

  const sentCampaign = await requestJson(`/api/marketing/campaigns/${crossSell._id}/send`, {
    method: 'PATCH',
    body: { approvedBy: userId },
  });
  if (sentCampaign.status !== 'Sent') {
    throw new Error(`Expected sent campaign status to be Sent, received ${sentCampaign.status}`);
  }
  console.log(`PASS approve and send: ${sentCampaign._id}`);

  console.log('All backend smoke tests passed.');
};

run().catch(async (error) => {
  console.error(`FAIL ${error.message}`);

  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  process.exit(1);
});
