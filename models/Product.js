const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      required: true,
      index: true,
    },
    sku: {
      type: String,
      trim: true,
      required: true,
      unique: true,
      index: true,
    },
    category: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    stock: {
      type: Number,
      min: 0,
      default: 0,
      index: true,
    },
    price: {
      type: Number,
      min: 0,
      required: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    imageUrl: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    collection: 'products',
    timestamps: true,
  }
);

productSchema.index({ name: 'text', sku: 'text', category: 'text' });

module.exports = mongoose.models.Product || mongoose.model('Product', productSchema);
