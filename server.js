const cors = require('cors');
const dotenv = require('dotenv');
const express = require('express');
const mongoose = require('mongoose');

dotenv.config();

const marketingRoutes = require('./routes/marketingRoutes');
const storefrontRoutes = require('./routes/storefrontRoutes');
const procurementRoutes = require('./routes/procurementRoutes');
const vendorRoutes = require('./routes/vendorRoutes');

const app = express();
const PORT = process.env.PORT || 5050;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/ai-marketing-workflow';

app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'ai-marketing-workflow',
  });
});

app.use('/api/marketing', marketingRoutes);
app.use('/api/storefront', storefrontRoutes);
app.use('/api/procurement', procurementRoutes);
app.use('/api/vendors', vendorRoutes);

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('MongoDB connection failed:', error.message);
    process.exit(1);
  });
