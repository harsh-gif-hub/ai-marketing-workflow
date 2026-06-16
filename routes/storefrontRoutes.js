const express = require('express');
const mongoose = require('mongoose');

const Product = require('../models/Product');
const { StorefrontError, createCheckoutService } = require('../services/checkoutService');

const router = express.Router();
const checkoutService = createCheckoutService();

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sendError = (res, error, fallbackMessage) => {
  if (error instanceof StorefrontError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
      unavailableItems: error.unavailableItems,
    });
  }

  return res.status(500).json({
    success: false,
    message: fallbackMessage,
    error: error.message,
  });
};

router.get('/health', (req, res) => {
  res.json({
    success: true,
    status: 'ok',
    workflow: 2,
    service: 'storefront',
  });
});

router.get('/products', async (req, res) => {
  try {
    const { category, search } = req.query;
    const limit = Math.max(1, Math.min(parseInt(req.query.limit, 10) || 50, 100));
    const filter = {};

    if (category) {
      filter.category = String(category).trim();
    }

    if (search) {
      const pattern = new RegExp(escapeRegex(String(search).trim()), 'i');
      filter.$or = [
        { name: pattern },
        { sku: pattern },
        { category: pattern },
      ];
    }

    const products = await Product.find(filter)
      .select('name sku category stock price description imageUrl')
      .sort({ name: 1 })
      .limit(limit)
      .lean();

    return res.json({
      success: true,
      count: products.length,
      data: products,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch storefront products.',
      error: error.message,
    });
  }
});

router.get('/products/:productId', async (req, res) => {
  try {
    const { productId } = req.params;

    if (!isValidObjectId(productId)) {
      return res.status(400).json({ success: false, message: 'A valid productId is required.' });
    }

    const product = await Product.findById(productId)
      .select('name sku category stock price description imageUrl')
      .lean();

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found.' });
    }

    return res.json({
      success: true,
      data: product,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch storefront product.',
      error: error.message,
    });
  }
});

router.post('/checkout', async (req, res) => {
  try {
    const { userId, customer, items } = req.body;

    if (userId && !isValidObjectId(userId)) {
      return res.status(400).json({ success: false, message: 'userId must be a valid ObjectId when provided.' });
    }

    if (Array.isArray(items)) {
      const invalidProduct = items.find((item) => item && item.productId && !isValidObjectId(item.productId));
      if (invalidProduct) {
        return res.status(400).json({ success: false, message: 'Each productId must be a valid ObjectId.' });
      }
    }

    const result = await checkoutService.confirmCheckout({ userId, customer, items });

    return res.status(201).json({
      success: true,
      message: 'Order confirmed.',
      data: result,
    });
  } catch (error) {
    return sendError(res, error, 'Failed to confirm checkout.');
  }
});

module.exports = router;
