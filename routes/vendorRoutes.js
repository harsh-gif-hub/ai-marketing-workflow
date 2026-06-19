const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();

const VendorNegotiation = require('../models/workflow4/VendorNegotiation');
const Product = require('../models/workflow3/SharedProduct');
const { parseVendorQuotation, compareVendors } = require('../services/llmVendorService');

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

// ─── Health ──────────────────────────────────────────────────
router.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    workflow: 4,
    description: 'Vendor Negotiation & Quotation Comparison',
    llmMode: process.env.LLM_MODE || 'local'
  });
});

// ─── GET /negotiations ─ list all negotiations ────────────────
router.get('/negotiations', async (req, res) => {
  try {
    const { status, limit } = req.query;

    const filter = {};
    if (status && ['Open', 'Comparing', 'Decided', 'Cancelled'].includes(status)) {
      filter.status = status;
    }

    const pageLimit = Math.max(1, Math.min(parseInt(limit, 10) || 50, 200));

    const negotiations = await VendorNegotiation.find(filter)
      .sort({ createdAt: -1 })
      .limit(pageLimit)
      .lean();

    res.status(200).json({
      success: true,
      count: negotiations.length,
      data: negotiations
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── GET /negotiations/:id ─ single negotiation ───────────────
router.get('/negotiations/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: 'Invalid negotiation ID.' });
    }

    const negotiation = await VendorNegotiation.findById(id).lean();
    if (!negotiation) {
      return res.status(404).json({ success: false, error: 'Negotiation not found.' });
    }

    res.status(200).json({ success: true, data: negotiation });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── POST /negotiations ─ create a new negotiation ────────────
router.post('/negotiations', async (req, res) => {
  try {
    const { productId, quantityNeeded, createdBy } = req.body;

    if (!isValidObjectId(productId)) {
      return res.status(400).json({ success: false, error: 'Valid productId is required.' });
    }

    if (!quantityNeeded || quantityNeeded < 1) {
      return res.status(400).json({ success: false, error: 'quantityNeeded must be at least 1.' });
    }

    const product = await Product.findById(productId).lean();
    if (!product) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    const negotiation = await VendorNegotiation.create({
      productId: product._id,
      productName: product.name || product.productName || 'Unknown',
      quantityNeeded,
      status: 'Open',
      createdBy: isValidObjectId(createdBy) ? createdBy : null
    });

    res.status(201).json({ success: true, data: negotiation });
  } catch (error) {
    console.error('[VENDOR] /negotiations POST error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── POST /negotiations/:id/quotations ─ add a vendor reply ──
router.post('/negotiations/:id/quotations', async (req, res) => {
  try {
    const { id } = req.params;
    const { vendorName, vendorEmail, rawReplyText } = req.body;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: 'Invalid negotiation ID.' });
    }

    if (!vendorName || !vendorName.trim()) {
      return res.status(400).json({ success: false, error: 'vendorName is required.' });
    }

    if (!rawReplyText || !rawReplyText.trim()) {
      return res.status(400).json({ success: false, error: 'rawReplyText is required.' });
    }

    const negotiation = await VendorNegotiation.findById(id);
    if (!negotiation) {
      return res.status(404).json({ success: false, error: 'Negotiation not found.' });
    }

    if (negotiation.status === 'Decided' || negotiation.status === 'Cancelled') {
      return res.status(400).json({
        success: false,
        error: `Cannot add quotations to a negotiation with status "${negotiation.status}".`
      });
    }

    // AI parses the raw vendor reply into structured fields
    const parsed = await parseVendorQuotation(
      rawReplyText,
      negotiation.productName,
      negotiation.quantityNeeded
    );

    const newQuotation = {
      vendorName: vendorName.trim(),
      vendorEmail: vendorEmail ? vendorEmail.trim() : '',
      rawReplyText: rawReplyText.trim(),
      ...parsed
    };

    negotiation.quotations.push(newQuotation);
    await negotiation.save();

    console.log(`[VENDOR] Quotation from "${vendorName}" added to negotiation ${id}.`);
    res.status(201).json({ success: true, data: negotiation });
  } catch (error) {
    console.error('[VENDOR] /quotations POST error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── POST /negotiations/:id/compare ─ AI scores all vendors ──
router.post('/negotiations/:id/compare', async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: 'Invalid negotiation ID.' });
    }

    const negotiation = await VendorNegotiation.findById(id);
    if (!negotiation) {
      return res.status(404).json({ success: false, error: 'Negotiation not found.' });
    }

    if (negotiation.quotations.length === 0) {
      return res.status(400).json({ success: false, error: 'No quotations to compare yet.' });
    }

    const comparison = await compareVendors(
      negotiation.quotations,
      negotiation.productName,
      negotiation.quantityNeeded
    );

    // Write AI scores back into each quotation
    for (const scoreEntry of comparison.scores) {
      const match = negotiation.quotations.find(
        (q) => q.vendorName.toLowerCase() === scoreEntry.vendorName.toLowerCase()
      );
      if (match) {
        match.aiScore = scoreEntry.score;
        match.aiScoreReasoning = scoreEntry.reasoning;
      }
    }

    negotiation.aiRecommendedVendor = comparison.recommendedVendor;
    negotiation.aiComparisonSummary = comparison.comparisonSummary;
    negotiation.status = 'Comparing';

    await negotiation.save();

    console.log(`[VENDOR] AI comparison complete for negotiation ${id}. Recommended: ${comparison.recommendedVendor}`);
    res.status(200).json({ success: true, data: negotiation });
  } catch (error) {
    console.error('[VENDOR] /compare error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── POST /negotiations/:id/decide ─ finalise vendor choice ──
router.post('/negotiations/:id/decide', async (req, res) => {
  try {
    const { id } = req.params;
    const { decidedVendor } = req.body;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: 'Invalid negotiation ID.' });
    }

    if (!decidedVendor || !decidedVendor.trim()) {
      return res.status(400).json({ success: false, error: 'decidedVendor name is required.' });
    }

    const negotiation = await VendorNegotiation.findById(id);
    if (!negotiation) {
      return res.status(404).json({ success: false, error: 'Negotiation not found.' });
    }

    if (negotiation.status === 'Decided') {
      return res.status(400).json({ success: false, error: 'This negotiation is already decided.' });
    }

    const vendorExists = negotiation.quotations.some(
      (q) => q.vendorName.toLowerCase() === decidedVendor.trim().toLowerCase()
    );
    if (!vendorExists) {
      return res.status(400).json({
        success: false,
        error: `Vendor "${decidedVendor}" has no quotation in this negotiation.`
      });
    }

    negotiation.decidedVendor = decidedVendor.trim();
    negotiation.decidedAt = new Date();
    negotiation.status = 'Decided';

    await negotiation.save();

    console.log(`[VENDOR] Negotiation ${id} decided: "${decidedVendor}" selected.`);
    res.status(200).json({ success: true, data: negotiation });
  } catch (error) {
    console.error('[VENDOR] /decide error:', error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ─── PATCH /negotiations/:id/cancel ─ cancel a negotiation ───
router.patch('/negotiations/:id/cancel', async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: 'Invalid negotiation ID.' });
    }

    const negotiation = await VendorNegotiation.findByIdAndUpdate(
      id,
      { $set: { status: 'Cancelled' } },
      { new: true, runValidators: true }
    ).lean();

    if (!negotiation) {
      return res.status(404).json({ success: false, error: 'Negotiation not found.' });
    }

    res.status(200).json({ success: true, data: negotiation });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
