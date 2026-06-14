const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();

const ProcurementAlert = require('../models/workflow3/ProcurementAlert');
const Product = require('../models/workflow3/SharedProduct');
const Order = require('../models/workflow3/SharedOrder');
const { predictShortage } = require('../services/llmForecastingService');

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ─── Helper: compute daily burn rate from sales history ──────
function computeDailyBurnRate(salesHistory) {
  const totalSales = salesHistory.reduce((a, b) => a + b, 0);
  const weeks = salesHistory.length || 1;
  return totalSales / (weeks * 7);
}

// ─── Health ─────────────────────────────────────────────────
router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    workflow: 3,
    description: 'Procurement & Shortage Analytics',
    llmMode: process.env.LLM_MODE || 'local'
  });
});

// ─── GET /inventory ─ product stock levels ──────────────────
router.get('/inventory', async (req, res) => {
  try {
    const products = await Product.find(
      {},
      { name: 1, sku: 1, category: 1, stock: 1, price: 1 }
    ).sort({ stock: 1 }).lean();

    res.status(200).json({
      success: true,
      count: products.length,
      data: products
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── Helper: build weekly sales history from orders ──────────
async function buildSalesHistory(product, weeksBack = 4) {
  const now = new Date();
  const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;
  const cutoffDate = new Date(now.getTime() - weeksBack * MS_PER_WEEK);

  const productName = product.name || product.productName || 'Unknown';
  const productId = product._id;

  const result = await Order.aggregate([
    // Step 1: Broadened status match
    {
      $match: {
        purchasedAt: { $gte: cutoffDate, $lte: now },
        status: { $in: ['Paid', 'Fulfilled', 'paid', 'completed', 'success'] }
      }
    },
    // Step 2: explode each order into one doc per line item
    { $unwind: '$items' },
    // Step 3: Adaptive Schema Matching (handles different cart formats)
    {
      $match: {
        $or: [
          { 'items.productId': productId },
          { 'items.product_id': productId },
          { 'items.productName': { $regex: new RegExp(escapeRegex(productName), 'i') } },
          { 'items.name': { $regex: new RegExp(escapeRegex(productName), 'i') } },
          { 'items.title': { $regex: new RegExp(escapeRegex(productName), 'i') } }
        ]
      }
    },
    // Step 4: group by weeks ago, using adaptive quantity fallback
    {
      $group: {
        _id: {
          $min: [
            weeksBack - 1,
            {
              $floor: {
                $divide: [
                  { $subtract: [now, '$purchasedAt'] },
                  MS_PER_WEEK
                ]
              }
            }
          ]
        },
        totalQty: { 
          $sum: { $ifNull: ['$items.quantity', { $ifNull: ['$items.qty', 1] }] } 
        }
      }
    }
  ]);

  // Build the output array: index 0 = oldest, index weeksBack-1 = newest
  const history = Array(weeksBack).fill(0);
  for (const group of result) {
    const weeksAgo = group._id;
    if (weeksAgo >= 0 && weeksAgo < weeksBack) {
      const index = weeksBack - 1 - weeksAgo;
      history[index] = group.totalQty;
    }
  }

  return history;
}

// ─── Helper: build and save/update a single alert ───────────
async function buildAndSaveAlert(product, forceFallback = false) {
  const productName = product.name || product.productName || 'Unknown';
  const currentStock = typeof product.stock === 'number' ? product.stock : 0;

  // Pass full product object for adaptive schema matching
  const salesHistory = await buildSalesHistory(product, 4);
  const analysis = await predictShortage(
    { name: productName, stock: currentStock },
    salesHistory,
    forceFallback
  );

  const dailyBurnRate = computeDailyBurnRate(salesHistory);

  // findOneAndUpdate with upsert:
  //   - if an alert exists for this product → replace all fields
  //   - if not → create a fresh alert document
  // timestamps:true in the schema handles updatedAt automatically.
  const alert = await ProcurementAlert.findOneAndUpdate(
    { productId: product._id },
    {
      $set: {
        productName,
        currentStock,
        dailyBurnRate,
        predictedDaysRemaining: analysis.daysRemaining,
        urgencyStatus: analysis.urgency,
        aiReasoning: analysis.reasoning,
        source: analysis.source,
        resolvedAt: null
      }
    },
    { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true }
  );

  return alert;
}

// ─── POST /forecast/:productId ──────────────────────────────
router.post('/forecast/:productId', async (req, res) => {
  try {
    const { productId } = req.params;
    const forceFallback = req.query.forceFallback === 'true';

    if (!isValidObjectId(productId)) {
      return res.status(400).json({ success: false, error: 'Invalid productId.' });
    }

    const product = await Product.findById(productId).lean();
    if (!product) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    const alert = await buildAndSaveAlert(product, forceFallback);
    res.status(200).json({ success: true, data: alert });
  } catch (error) {
    console.error('[PROCUREMENT] /forecast error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── POST /forecast-all ─ bulk forecast all products ────────
router.post('/forecast-all', async (req, res) => {
  try {
    const products = await Product.find().lean();

    if (products.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'No products found in inventory.',
        data: []
      });
    }

    const results = [];
    const errors = [];

    for (const product of products) {
      try {
        const alert = await buildAndSaveAlert(product);
        results.push(alert);
      } catch (err) {
        console.error(`[PROCUREMENT] Failed to forecast product "${product.name}" (${product._id}):`, err.message);
        errors.push({ productId: product._id, productName: product.name, error: err.message });
      }
    }

    res.status(200).json({
      success: true,
      count: results.length,
      failedCount: errors.length,
      errors: errors.length > 0 ? errors : undefined,
      data: results
    });
  } catch (error) {
    console.error('[PROCUREMENT] /forecast-all error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── GET /alerts ─────────────────────────────────────────────
router.get('/alerts', async (req, res) => {
  try {
    const { urgency, limit } = req.query;

    const filter = {};
    if (urgency && ['low', 'medium', 'critical'].includes(urgency)) {
      filter.urgencyStatus = urgency;
    }

    const pageLimit = Math.max(1, Math.min(parseInt(limit, 10) || 50, 200));

    // Sort by Urgency (Critical -> Medium -> Low) then by most recently updated
    const alerts = await ProcurementAlert.aggregate([
      { $match: filter },
      {
        $addFields: {
          sortPriority: {
            $switch: {
              branches: [
                { case: { $eq: ['$urgencyStatus', 'critical'] }, then: 1 },
                { case: { $eq: ['$urgencyStatus', 'medium'] }, then: 2 },
                { case: { $eq: ['$urgencyStatus', 'low'] }, then: 3 }
              ],
              default: 4
            }
          }
        }
      },
      { $sort: { sortPriority: 1, predictedDaysRemaining: 1, updatedAt: -1 } },
      { $limit: pageLimit }
    ]);

    res.status(200).json({
      success: true,
      count: alerts.length,
      data: alerts
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
