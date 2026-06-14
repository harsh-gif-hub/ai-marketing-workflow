/**
 * Smoke-test script for Workflow 3: Procurement & Shortage Analytics.
 * Requires the server to be running on the configured PORT.
 *
 * Usage: node scripts/testProcurement.js
 */
const http = require('http');
const dotenv = require('dotenv');

dotenv.config();

const PORT = process.env.PORT || 5050;
const API_BASE = process.env.API_BASE_URL || `http://localhost:${PORT}`;

const requestJson = (path, options = {}) => new Promise((resolve, reject) => {
  const url = new URL(path, API_BASE);
  const body = options.body ? JSON.stringify(options.body) : null;

  const req = http.request(
    url,
    {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {})
      }
    },
    (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const parsed = data ? JSON.parse(data) : null;
          if (res.statusCode < 200 || res.statusCode >= 300) {
            reject(new Error(`${options.method || 'GET'} ${path} -> ${res.statusCode}: ${data}`));
            return;
          }
          resolve(parsed);
        } catch (err) {
          reject(new Error(`Invalid JSON from ${path}: ${data}`));
        }
      });
    }
  );
  req.on('error', reject);
  if (body) req.write(body);
  req.end();
});

const assert = (condition, label) => {
  if (!condition) throw new Error(`Assertion failed: ${label}`);
};

const run = async () => {
  console.log(`\nTesting Workflow 3 at ${API_BASE}\n`);

  // 1. Health
  const health = await requestJson('/api/procurement/health');
  assert(health.status === 'healthy', 'health status is healthy');
  assert(health.workflow === 3, 'workflow is 3');
  console.log('PASS  GET /api/procurement/health');

  // 2. Inventory
  const inventory = await requestJson('/api/procurement/inventory');
  assert(inventory.success === true, 'inventory success');
  console.log(`PASS  GET /api/procurement/inventory (${inventory.count} products)`);

  // 3. Forecast a product (if any exist)
  if (inventory.count > 0) {
    const firstProduct = inventory.data[0];
    const forecast = await requestJson(`/api/procurement/forecast/${firstProduct._id}`, {
      method: 'POST'
    });
    assert(forecast.success === true, 'forecast success');
    assert(forecast.data.productId, 'alert has productId');
    assert(forecast.data.urgencyStatus, 'alert has urgencyStatus');
    assert(forecast.data.aiReasoning, 'alert has aiReasoning');
    console.log(`PASS  POST /api/procurement/forecast/${firstProduct._id}`);
    console.log(`      -> ${forecast.data.urgencyStatus.toUpperCase()}: ${forecast.data.predictedDaysRemaining} days, source=${forecast.data.source}`);
  } else {
    console.log('SKIP  POST /api/procurement/forecast -- no products seeded');
  }

  // 4. Alerts
  const alerts = await requestJson('/api/procurement/alerts');
  assert(alerts.success === true, 'alerts success');
  console.log(`PASS  GET /api/procurement/alerts (${alerts.count} alerts)`);

  // 5. Alerts with urgency filter
  const critical = await requestJson('/api/procurement/alerts?urgency=critical');
  assert(critical.success === true, 'critical filter success');
  console.log(`PASS  GET /api/procurement/alerts?urgency=critical (${critical.count} alerts)`);

  // 6. Global health (ensure existing routes still work)
  const globalHealth = await requestJson('/api/health');
  assert(globalHealth.status === 'ok', 'global health ok');
  console.log('PASS  GET /api/health (existing route still works)');

  console.log('\n=======================================');
  console.log('  All Workflow 3 smoke tests passed.');
  console.log('=======================================\n');
};

run().catch((error) => {
  console.error(`\nFAIL  ${error.message}\n`);
  process.exit(1);
});
