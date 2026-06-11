const mongoose = require('mongoose');

const CAMPAIGN_TYPES = [
  'Cross-Sell',
  'Cart-Abandonment',
  'Upsell',
  'Win-Back',
  'Welcome',
  'Re-Engagement',
  'Promotional',
];

const CAMPAIGN_STATUSES = ['Draft', 'Approved', 'Sent'];

const campaignSchema = new mongoose.Schema(
  {
    campaignType: {
      type: String,
      enum: CAMPAIGN_TYPES,
      required: true,
    },
    status: {
      type: String,
      enum: CAMPAIGN_STATUSES,
      default: 'Draft',
      required: true,
    },
    targetUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    relatedOrder: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
      index: true,
    },
    triggerSource: {
      type: String,
      trim: true,
      default: null,
    },
    triggerMetadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    generatedSubjectLine: {
      type: String,
      trim: true,
      required: true,
    },
    generatedBodyContent: {
      type: String,
      trim: true,
      required: true,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    sentAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

campaignSchema.index({ campaignType: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Campaign', campaignSchema);
module.exports.CAMPAIGN_TYPES = CAMPAIGN_TYPES;
module.exports.CAMPAIGN_STATUSES = CAMPAIGN_STATUSES;
