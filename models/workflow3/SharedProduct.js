const mongoose = require('mongoose');

// Read-only access to the shared 'products' collection.
// strict: false allows reading any fields defined by other workflows.
const SharedProductSchema = new mongoose.Schema({}, {
  strict: false,
  collection: 'products'
});

module.exports = mongoose.models.Product || mongoose.model('Product', SharedProductSchema);
