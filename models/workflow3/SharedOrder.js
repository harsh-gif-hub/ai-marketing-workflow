const mongoose = require('mongoose');

// Read-only access to the shared 'orders' collection.
// strict: false allows reading any fields defined by other workflows.
const SharedOrderSchema = new mongoose.Schema({}, {
  strict: false,
  collection: 'orders'
});

module.exports = mongoose.models.Order || mongoose.model('Order', SharedOrderSchema);
