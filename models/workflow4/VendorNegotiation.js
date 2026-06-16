const mongoose = require('mongoose');

const NEGOTIATION_STATUSES = ['Open', 'Comparing', 'Decided', 'Cancelled'];

const quotationSchema = new mongoose.Schema(
  {
    vendorName: {
      type: String,
      trim: true,
      required: true,
    },
    vendorEmail: {
      type: String,
      trim: true,
      default: '',
    },
    rawReplyText: {
      type: String,
      trim: true,
      required: true,
    },
    pricePerUnit: {
      type: Number,
      min: 0,
      default: null,
    },
    totalCost: {
      type: Number,
      min: 0,
      default: null,
    },
    deliveryDays: {
      type: Number,
      min: 0,
      default: null,
    },
    warranty: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    aiScore: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },
    aiScoreReasoning: {
      type: String,
      trim: true,
      default: '',
    },
    parsedByAI: {
      type: Boolean,
      default: false,
    },
  },
  {
    _id: true,
    timestamps: true,
  }
);

const vendorNegotiationSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    productName: {
      type: String,
      trim: true,
      required: true,
    },
    quantityNeeded: {
      type: Number,
      min: 1,
      required: true,
    },
    status: {
      type: String,
      enum: NEGOTIATION_STATUSES,
      default: 'Open',
      required: true,
    },
    quotations: {
      type: [quotationSchema],
      default: [],
    },
    aiRecommendedVendor: {
      type: String,
      trim: true,
      default: null,
    },
    aiComparisonSummary: {
      type: String,
      trim: true,
      default: null,
    },
    decidedVendor: {
      type: String,
      trim: true,
      default: null,
    },
    decidedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

vendorNegotiationSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('VendorNegotiation', vendorNegotiationSchema);
module.exports.NEGOTIATION_STATUSES = NEGOTIATION_STATUSES;
