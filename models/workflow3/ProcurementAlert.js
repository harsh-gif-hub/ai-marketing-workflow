const mongoose = require('mongoose');

const ProcurementAlertSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      unique: true,   // ← ensures one alert per product, prevents duplicates
      index: true
    },
    productName: {
      type: String,
      trim: true,
      default: ''
    },
    currentStock: {
      type: Number,
      required: true
    },
    dailyBurnRate: {
      type: Number,
      default: 0
    },
    predictedDaysRemaining: {
      type: Number,
      required: true
    },
    urgencyStatus: {
      type: String,
      enum: ['low', 'medium', 'critical'],
      required: true,
      index: true
    },
    aiReasoning: {
      type: String,
      required: true
    },
    source: {
      type: String,
      enum: ['ai-cloud', 'ai-local', 'fallback-math'],
      default: 'fallback-math'
    },
    resolvedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true  // ← auto-manages createdAt + updatedAt correctly
  }
);

// Compound index for fast per-product alert lookup sorted by recency
ProcurementAlertSchema.index({ productId: 1, updatedAt: -1 });
ProcurementAlertSchema.index({ urgencyStatus: 1, updatedAt: -1 });

module.exports = mongoose.model('ProcurementAlert', ProcurementAlertSchema, 'procurement_alerts');
