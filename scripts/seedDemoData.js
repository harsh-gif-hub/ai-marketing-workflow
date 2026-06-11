const dotenv = require('dotenv');
const mongoose = require('mongoose');

const Order = require('../models/Order');
const User = require('../models/User');

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ai-marketing-workflow';

const seed = async () => {
  await mongoose.connect(MONGODB_URI);

  const user = await User.findOneAndUpdate(
    { email: 'maya.demo@example.com' },
    {
      firstName: 'Maya',
      lastName: 'Shah',
      email: 'maya.demo@example.com',
      phone: '+15550101010',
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
        productName: 'Hydrating Face Serum',
        category: 'Skincare',
        quantity: 1,
        price: 32,
      },
      {
        productName: 'SPF 50 Mineral Sunscreen',
        category: 'Skincare',
        quantity: 1,
        price: 24,
      },
    ],
    totalAmount: 56,
    status: 'Paid',
    purchasedAt: new Date(),
  });

  console.log(JSON.stringify({
    userId: user._id,
    orderId: order._id,
  }, null, 2));

  await mongoose.disconnect();
};

seed().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
