const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');

const WAREHOUSE_BY_CATEGORY = {
  Electronics: 'WH-NORTH',
  Skincare: 'WH-EAST',
  Apparel: 'WH-EAST',
  Kitchen: 'WH-SOUTH',
  Grocery: 'WH-SOUTH',
};

class StorefrontError extends Error {
  constructor(message, statusCode, details = {}) {
    super(message);
    this.name = 'StorefrontError';
    this.statusCode = statusCode;
    Object.assign(this, details);
  }
}

const toIdString = (id) => String(id);

const getWarehouseCodeForProduct = (product) => WAREHOUSE_BY_CATEGORY[product.category] || 'WH-CENTRAL';

const normalizeCheckoutItems = (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new StorefrontError('Checkout requires at least one item.', 400);
  }

  const quantityByProduct = new Map();

  for (const item of items) {
    const productId = item && item.productId ? toIdString(item.productId).trim() : '';
    const quantity = Number(item && item.quantity);

    if (!productId) {
      throw new StorefrontError('Each checkout item requires a productId.', 400);
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new StorefrontError('Each checkout item quantity must be a positive integer.', 400);
    }

    quantityByProduct.set(productId, (quantityByProduct.get(productId) || 0) + quantity);
  }

  return [...quantityByProduct.entries()].map(([productId, quantity]) => ({ productId, quantity }));
};

const buildCustomerSnapshot = (user) => ({
  firstName: user.firstName || '',
  lastName: user.lastName || '',
  name: user.name || [user.firstName, user.lastName].filter(Boolean).join(' '),
  email: user.email || '',
  phone: user.phone || '',
});

const resolveCheckoutUser = async ({ userId, customer }, UserModel) => {
  if (userId) {
    const user = await UserModel.findById(userId).lean();
    if (!user) {
      throw new StorefrontError('User not found.', 404);
    }
    return user;
  }

  const email = customer && customer.email ? String(customer.email).trim().toLowerCase() : '';
  const firstName = customer && customer.firstName ? String(customer.firstName).trim() : '';

  if (!email || !firstName) {
    throw new StorefrontError('Either userId or customer firstName and email are required.', 400);
  }

  const lastName = customer && customer.lastName ? String(customer.lastName).trim() : '';
  const phone = customer && customer.phone ? String(customer.phone).trim() : '';
  const name = [firstName, lastName].filter(Boolean).join(' ');

  return UserModel.findOneAndUpdate(
    { email },
    {
      $setOnInsert: {
        firstName,
        lastName,
        name,
        email,
        phone,
      },
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
      runValidators: true,
    }
  ).lean();
};

const getProductsById = async (items, ProductModel) => {
  const products = await ProductModel.find({
    _id: { $in: items.map((item) => item.productId) },
  }).lean();
  const productById = new Map(products.map((product) => [toIdString(product._id), product]));

  const missingItems = items
    .filter((item) => !productById.has(item.productId))
    .map((item) => ({ productId: item.productId, requestedQuantity: item.quantity }));

  if (missingItems.length > 0) {
    throw new StorefrontError('One or more products were not found.', 404, { unavailableItems: missingItems });
  }

  return productById;
};

const assertStockAvailable = (items, productById) => {
  const unavailableItems = items
    .map((item) => {
      const product = productById.get(item.productId);
      const availableStock = Number(product.stock || 0);

      if (availableStock >= item.quantity) {
        return null;
      }

      return {
        productId: item.productId,
        productName: product.name,
        sku: product.sku,
        requestedQuantity: item.quantity,
        availableStock,
      };
    })
    .filter(Boolean);

  if (unavailableItems.length > 0) {
    throw new StorefrontError('Insufficient inventory for one or more items.', 409, { unavailableItems });
  }
};

const rollbackStock = async (decrementedItems, ProductModel) => {
  await Promise.all(decrementedItems.map((item) => ProductModel.updateOne(
    { _id: item.productId },
    { $inc: { stock: item.quantity } }
  )));
};

const createCheckoutService = (models = {}) => {
  const ProductModel = models.Product || Product;
  const UserModel = models.User || User;
  const OrderModel = models.Order || Order;

  const confirmCheckout = async ({ userId, customer, items }) => {
    const normalizedItems = normalizeCheckoutItems(items);
    const [user, productById] = await Promise.all([
      resolveCheckoutUser({ userId, customer }, UserModel),
      getProductsById(normalizedItems, ProductModel),
    ]);

    assertStockAvailable(normalizedItems, productById);

    const decrementedItems = [];
    const updatedInventory = [];

    try {
      for (const item of normalizedItems) {
        const updatedProduct = await ProductModel.findOneAndUpdate(
          {
            _id: item.productId,
            stock: { $gte: item.quantity },
          },
          {
            $inc: { stock: -item.quantity },
          },
          {
            new: true,
            runValidators: true,
          }
        ).lean();

        if (!updatedProduct) {
          throw new StorefrontError('Inventory changed before checkout could be confirmed.', 409, {
            unavailableItems: [{
              productId: item.productId,
              requestedQuantity: item.quantity,
              availableStock: 0,
            }],
          });
        }

        decrementedItems.push(item);
        updatedInventory.push({
          productId: toIdString(updatedProduct._id),
          sku: updatedProduct.sku,
          remainingStock: Number(updatedProduct.stock || 0),
        });
      }

      const orderItems = normalizedItems.map((item) => {
        const product = productById.get(item.productId);
        return {
          product: product._id,
          productName: product.name,
          sku: product.sku || '',
          category: product.category || '',
          quantity: item.quantity,
          price: Number(product.price || 0),
        };
      });

      const warehouseAllocations = normalizedItems.map((item) => {
        const product = productById.get(item.productId);
        return {
          product: product._id,
          sku: product.sku || '',
          productName: product.name,
          quantity: item.quantity,
          warehouseCode: getWarehouseCodeForProduct(product),
        };
      });

      const totalAmount = orderItems.reduce(
        (sum, item) => sum + item.quantity * item.price,
        0
      );

      const order = await OrderModel.create({
        user: user._id,
        items: orderItems,
        totalAmount,
        status: 'Paid',
        customerSnapshot: buildCustomerSnapshot(user),
        warehouseAllocations,
        purchasedAt: new Date(),
      });

      return {
        order: typeof order.toObject === 'function' ? order.toObject() : order,
        allocations: warehouseAllocations,
        inventory: updatedInventory,
      };
    } catch (error) {
      await rollbackStock(decrementedItems, ProductModel);
      throw error;
    }
  };

  return { confirmCheckout };
};

module.exports = {
  StorefrontError,
  createCheckoutService,
  getWarehouseCodeForProduct,
  normalizeCheckoutItems,
};
