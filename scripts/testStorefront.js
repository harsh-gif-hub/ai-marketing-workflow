const assert = require('assert');

const { createCheckoutService, getWarehouseCodeForProduct } = require('../services/checkoutService');
const storefrontRoutes = require('../routes/storefrontRoutes');

class FakeQuery {
  constructor(value) {
    this.value = value;
  }

  lean() {
    return Promise.resolve(this.value);
  }
}

const clone = (value) => JSON.parse(JSON.stringify(value));

function createFakeModels({ products, users = [], failOrderCreate = false }) {
  const productStore = new Map(products.map((product) => [product._id, clone(product)]));
  const userStore = new Map(users.map((user) => [user._id, clone(user)]));
  const orders = [];

  const Product = {
    find(filter) {
      const ids = new Set((filter._id && filter._id.$in) || []);
      return new FakeQuery([...productStore.values()].filter((product) => ids.has(product._id)));
    },
    findOneAndUpdate(filter, update) {
      const product = productStore.get(filter._id);
      if (!product || product.stock < filter.stock.$gte) {
        return new FakeQuery(null);
      }

      product.stock += update.$inc.stock;
      productStore.set(product._id, product);
      return new FakeQuery(clone(product));
    },
    async updateOne(filter, update) {
      const product = productStore.get(filter._id);
      if (product) {
        product.stock += update.$inc.stock;
        productStore.set(product._id, product);
      }
      return { acknowledged: true };
    },
  };

  const User = {
    findById(id) {
      return new FakeQuery(userStore.get(id) || null);
    },
    findOneAndUpdate(filter, update) {
      const existing = [...userStore.values()].find((user) => user.email === filter.email);
      if (existing) {
        Object.assign(existing, update.$setOnInsert || {});
        userStore.set(existing._id, existing);
        return new FakeQuery(clone(existing));
      }

      const created = {
        _id: `user-${userStore.size + 1}`,
        ...(update.$setOnInsert || {}),
      };
      userStore.set(created._id, created);
      return new FakeQuery(clone(created));
    },
  };

  const Order = {
    async create(payload) {
      if (failOrderCreate) {
        throw new Error('order write failed');
      }
      const order = { _id: `order-${orders.length + 1}`, ...clone(payload) };
      orders.push(order);
      return order;
    },
  };

  return {
    Product,
    User,
    Order,
    getProduct: (id) => clone(productStore.get(id)),
    getOrders: () => clone(orders),
  };
}

async function testSuccessfulCheckoutDecrementsStockAndCreatesAllocation() {
  const models = createFakeModels({
    products: [
      {
        _id: 'p1',
        name: 'Mechanical Keyboard',
        sku: 'ELC-004',
        category: 'Electronics',
        stock: 5,
        price: 110,
      },
    ],
    users: [{ _id: 'u1', firstName: 'Ava', email: 'ava@example.com' }],
  });
  const checkoutService = createCheckoutService(models);

  const result = await checkoutService.confirmCheckout({
    userId: 'u1',
    items: [{ productId: 'p1', quantity: 2 }],
  });

  assert.strictEqual(result.order.totalAmount, 220);
  assert.strictEqual(models.getProduct('p1').stock, 3);
  assert.strictEqual(result.allocations[0].warehouseCode, 'WH-NORTH');
  assert.strictEqual(result.order.items[0].productName, 'Mechanical Keyboard');
  assert.strictEqual(result.inventory[0].remainingStock, 3);
}

async function testInsufficientStockDoesNotCreateOrderOrMutateInventory() {
  const models = createFakeModels({
    products: [
      {
        _id: 'p2',
        name: 'Organic Matcha Powder',
        sku: 'GRC-002',
        category: 'Grocery',
        stock: 1,
        price: 28,
      },
    ],
    users: [{ _id: 'u1', firstName: 'Ava', email: 'ava@example.com' }],
  });
  const checkoutService = createCheckoutService(models);

  await assert.rejects(
    () => checkoutService.confirmCheckout({
      userId: 'u1',
      items: [{ productId: 'p2', quantity: 3 }],
    }),
    (error) => {
      assert.strictEqual(error.statusCode, 409);
      assert.strictEqual(error.unavailableItems[0].availableStock, 1);
      return true;
    }
  );

  assert.strictEqual(models.getProduct('p2').stock, 1);
  assert.strictEqual(models.getOrders().length, 0);
}

async function testOrderFailureRollsBackStock() {
  const models = createFakeModels({
    failOrderCreate: true,
    products: [
      {
        _id: 'p3',
        name: 'Cotton Crew T-Shirt',
        sku: 'APP-001',
        category: 'Apparel',
        stock: 7,
        price: 20,
      },
    ],
    users: [{ _id: 'u1', firstName: 'Ava', email: 'ava@example.com' }],
  });
  const checkoutService = createCheckoutService(models);

  await assert.rejects(
    () => checkoutService.confirmCheckout({
      userId: 'u1',
      items: [{ productId: 'p3', quantity: 4 }],
    }),
    /order write failed/
  );

  assert.strictEqual(models.getProduct('p3').stock, 7);
}

async function run() {
  const routeSignatures = storefrontRoutes.stack
    .filter((layer) => layer.route)
    .map((layer) => `${Object.keys(layer.route.methods).sort().join(',').toUpperCase()} ${layer.route.path}`);

  assert(routeSignatures.includes('GET /health'));
  assert(routeSignatures.includes('GET /products'));
  assert(routeSignatures.includes('GET /products/:productId'));
  assert(routeSignatures.includes('POST /checkout'));

  assert.strictEqual(getWarehouseCodeForProduct({ category: 'Electronics' }), 'WH-NORTH');
  assert.strictEqual(getWarehouseCodeForProduct({ category: 'Kitchen' }), 'WH-SOUTH');
  assert.strictEqual(getWarehouseCodeForProduct({ category: 'Unknown' }), 'WH-CENTRAL');

  await testSuccessfulCheckoutDecrementsStockAndCreatesAllocation();
  await testInsufficientStockDoesNotCreateOrderOrMutateInventory();
  await testOrderFailureRollsBackStock();

  console.log('All storefront service tests passed.');
}

run().catch((error) => {
  console.error(`FAIL ${error.message}`);
  process.exit(1);
});
