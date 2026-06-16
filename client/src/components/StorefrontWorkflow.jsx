import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  Warehouse,
} from 'lucide-react';

import {
  checkoutStorefrontOrder,
  fetchStorefrontProduct,
  fetchStorefrontProducts,
} from '../services/storefrontApi.js';

const formatCurrency = (value) => `$${Number(value || 0).toFixed(2)}`;

const getAvailableStock = (product, products) => {
  const freshProduct = products.find((item) => item._id === product._id);
  return Number((freshProduct || product).stock || 0);
};

function ProductCatalogue({
  products,
  isLoading,
  selectedProductId,
  onSelectProduct,
  onAddToCart,
}) {
  if (isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div className="h-44 animate-pulse rounded-md border border-line bg-slate-100" key={index} />
        ))}
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="flex min-h-44 flex-col items-center justify-center rounded-md border border-dashed border-line bg-slate-50 px-4 py-8 text-center">
        <Package className="h-10 w-10 text-slate-300" />
        <h3 className="mt-3 text-sm font-semibold">No products available</h3>
        <p className="mt-1 text-sm text-slate-500">Run the storefront seed script or adjust the search filters.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {products.map((product) => {
        const isSelected = selectedProductId === product._id;
        const inStock = Number(product.stock || 0) > 0;

        return (
          <article
            className={`rounded-md border bg-white p-4 shadow-panel transition ${isSelected ? 'border-teal ring-2 ring-teal/10' : 'border-line hover:border-slate-300'}`}
            key={product._id}
          >
            <button
              className="flex w-full items-start gap-3 text-left"
              type="button"
              onClick={() => onSelectProduct(product)}
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-mist text-sm font-semibold text-teal">
                {product.category?.slice(0, 3).toUpperCase() || 'SKU'}
              </div>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-ink">{product.name}</h3>
                <p className="mt-1 text-xs text-slate-500">{product.sku || 'No SKU'} - {product.category || 'Uncategorized'}</p>
                <p className="mt-2 text-base font-semibold">{formatCurrency(product.price)}</p>
              </div>
            </button>

            <div className="mt-4 flex items-center justify-between gap-3">
              <span className={`text-xs font-semibold ${inStock ? 'text-emerald-700' : 'text-red-700'}`}>
                {inStock ? `${product.stock} in stock` : 'Out of stock'}
              </span>
              <button
                className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-teal px-3 text-sm font-semibold text-white transition hover:bg-teal/90 disabled:cursor-not-allowed disabled:bg-slate-300"
                type="button"
                disabled={!inStock}
                onClick={() => onAddToCart(product)}
              >
                <ShoppingCart className="h-4 w-4" />
                Add
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function ProductDetails({ product, isLoading, onAddToCart }) {
  return (
    <section className="rounded-md border border-line bg-white shadow-panel">
      <div className="border-b border-line px-4 py-4">
        <h2 className="text-base font-semibold">Product Details</h2>
        <p className="mt-1 text-sm text-slate-500">Selected item availability and checkout context.</p>
      </div>

      <div className="p-4">
        {isLoading ? (
          <div className="space-y-3">
            <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
            <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
            <div className="h-20 w-full animate-pulse rounded bg-slate-100" />
          </div>
        ) : product ? (
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-semibold">{product.name}</h3>
              <p className="mt-1 text-sm text-slate-500">{product.sku || 'No SKU'} - {product.category || 'Uncategorized'}</p>
            </div>
            <p className="text-sm leading-6 text-slate-600">
              {product.description || 'No description provided for this product.'}
            </p>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-md bg-slate-50 px-3 py-2">
                <span className="text-slate-500">Price</span>
                <p className="font-semibold">{formatCurrency(product.price)}</p>
              </div>
              <div className="rounded-md bg-slate-50 px-3 py-2">
                <span className="text-slate-500">Available</span>
                <p className="font-semibold">{Number(product.stock || 0)} units</p>
              </div>
            </div>
            <button
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-teal px-3 text-sm font-semibold text-white transition hover:bg-teal/90 disabled:cursor-not-allowed disabled:bg-slate-300"
              type="button"
              disabled={Number(product.stock || 0) <= 0}
              onClick={() => onAddToCart(product)}
            >
              <ShoppingCart className="h-4 w-4" />
              Add to Cart
            </button>
          </div>
        ) : (
          <div className="flex min-h-40 flex-col items-center justify-center text-center">
            <Package className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm text-slate-500">Select a product to inspect stock and pricing.</p>
          </div>
        )}
      </div>
    </section>
  );
}

function CartPanel({
  cartItems,
  products,
  onChangeQuantity,
  onRemoveItem,
}) {
  const total = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity * Number(item.product.price || 0), 0),
    [cartItems]
  );

  return (
    <section className="rounded-md border border-line bg-white shadow-panel">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4">
        <div>
          <h2 className="text-base font-semibold">Cart</h2>
          <p className="mt-1 text-sm text-slate-500">{cartItems.length} line items</p>
        </div>
        <ShoppingCart className="h-5 w-5 text-teal" />
      </div>

      <div className="p-4">
        {cartItems.length === 0 ? (
          <div className="flex min-h-32 flex-col items-center justify-center text-center">
            <ShoppingCart className="h-9 w-9 text-slate-300" />
            <p className="mt-3 text-sm text-slate-500">Add products to begin checkout.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {cartItems.map((item) => {
              const availableStock = getAvailableStock(item.product, products);
              return (
                <div className="rounded-md border border-line px-3 py-3" key={item.product._id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{item.product.name}</p>
                      <p className="mt-1 text-xs text-slate-500">{formatCurrency(item.product.price)} - {availableStock} available</p>
                    </div>
                    <button
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line text-slate-500 transition hover:border-red-200 hover:text-red-700"
                      type="button"
                      onClick={() => onRemoveItem(item.product._id)}
                      aria-label={`Remove ${item.product.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="flex items-center rounded-md border border-line">
                      <button
                        className="inline-flex h-8 w-8 items-center justify-center text-slate-600 transition hover:text-teal disabled:cursor-not-allowed disabled:text-slate-300"
                        type="button"
                        disabled={item.quantity <= 1}
                        onClick={() => onChangeQuantity(item.product._id, item.quantity - 1)}
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-10 text-center text-sm font-semibold tabular-nums">{item.quantity}</span>
                      <button
                        className="inline-flex h-8 w-8 items-center justify-center text-slate-600 transition hover:text-teal disabled:cursor-not-allowed disabled:text-slate-300"
                        type="button"
                        disabled={item.quantity >= availableStock}
                        onClick={() => onChangeQuantity(item.product._id, item.quantity + 1)}
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <span className="text-sm font-semibold">{formatCurrency(item.quantity * item.product.price)}</span>
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-between border-t border-line pt-3">
              <span className="text-sm font-medium text-slate-500">Total</span>
              <span className="text-lg font-semibold">{formatCurrency(total)}</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function CheckoutPanel({
  cartItems,
  customer,
  isSubmitting,
  orderResult,
  onCustomerChange,
  onCheckout,
}) {
  const isDisabled = isSubmitting
    || cartItems.length === 0
    || !customer.firstName.trim()
    || !customer.email.trim();

  return (
    <section className="rounded-md border border-line bg-white shadow-panel">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4">
        <div>
          <h2 className="text-base font-semibold">Checkout</h2>
          <p className="mt-1 text-sm text-slate-500">Inventory is verified before confirmation.</p>
        </div>
        <CreditCard className="h-5 w-5 text-coral" />
      </div>

      <div className="grid gap-3 p-4 sm:grid-cols-2">
        <label className="text-sm font-medium">
          First Name
          <input
            className="mt-1 h-10 w-full rounded-md border border-line px-3 text-sm outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/10"
            name="firstName"
            value={customer.firstName}
            onChange={onCustomerChange}
          />
        </label>
        <label className="text-sm font-medium">
          Last Name
          <input
            className="mt-1 h-10 w-full rounded-md border border-line px-3 text-sm outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/10"
            name="lastName"
            value={customer.lastName}
            onChange={onCustomerChange}
          />
        </label>
        <label className="text-sm font-medium sm:col-span-2">
          Email
          <input
            className="mt-1 h-10 w-full rounded-md border border-line px-3 text-sm outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/10"
            name="email"
            type="email"
            value={customer.email}
            onChange={onCustomerChange}
          />
        </label>
        <label className="text-sm font-medium sm:col-span-2">
          Phone
          <input
            className="mt-1 h-10 w-full rounded-md border border-line px-3 text-sm outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/10"
            name="phone"
            value={customer.phone}
            onChange={onCustomerChange}
          />
        </label>

        <button
          className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-coral px-4 text-sm font-semibold text-white transition hover:bg-coral/90 disabled:cursor-not-allowed disabled:bg-slate-300 sm:col-span-2"
          type="button"
          disabled={isDisabled}
          onClick={onCheckout}
        >
          {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
          Confirm Order
        </button>
      </div>

      {orderResult ? (
        <div className="border-t border-line px-4 py-4">
          <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Order confirmed</p>
              <p className="mt-1">Order ID: {orderResult.order?._id}</p>
            </div>
          </div>

          {orderResult.allocations?.length ? (
            <div className="mt-3 space-y-2">
              {orderResult.allocations.map((allocation) => (
                <div className="flex items-center justify-between gap-3 rounded-md bg-slate-50 px-3 py-2 text-xs" key={`${allocation.sku}-${allocation.warehouseCode}`}>
                  <span className="truncate">{allocation.productName}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-teal">
                    <Warehouse className="h-3.5 w-3.5" />
                    {allocation.warehouseCode}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function StorefrontWorkflow() {
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [cartItems, setCartItems] = useState([]);
  const [customer, setCustomer] = useState({
    firstName: 'Storefront',
    lastName: 'Demo',
    email: 'storefront.demo@example.com',
    phone: '+15550401010',
  });
  const [search, setSearch] = useState('');
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [orderResult, setOrderResult] = useState(null);

  const loadProducts = useCallback(async () => {
    try {
      setError('');
      setIsLoadingProducts(true);
      const response = await fetchStorefrontProducts({ search });
      setProducts(response.data || []);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsLoadingProducts(false);
    }
  }, [search]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleSelectProduct = async (product) => {
    try {
      setError('');
      setIsLoadingDetails(true);
      const response = await fetchStorefrontProduct(product._id);
      setSelectedProduct(response.data);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const handleAddToCart = (product) => {
    const availableStock = getAvailableStock(product, products);
    if (availableStock <= 0) return;

    setOrderResult(null);
    setMessage(`${product.name} added to cart.`);
    setCartItems((current) => {
      const existing = current.find((item) => item.product._id === product._id);
      if (!existing) {
        return [...current, { product, quantity: 1 }];
      }

      return current.map((item) => (
        item.product._id === product._id
          ? { ...item, quantity: Math.min(item.quantity + 1, availableStock) }
          : item
      ));
    });
  };

  const handleChangeQuantity = (productId, quantity) => {
    setCartItems((current) => current.map((item) => {
      if (item.product._id !== productId) return item;
      const availableStock = getAvailableStock(item.product, products);
      return { ...item, quantity: Math.max(1, Math.min(quantity, availableStock)) };
    }));
  };

  const handleRemoveItem = (productId) => {
    setCartItems((current) => current.filter((item) => item.product._id !== productId));
  };

  const handleCustomerChange = (event) => {
    setCustomer((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const handleCheckout = async () => {
    try {
      setError('');
      setMessage('');
      setOrderResult(null);
      setIsSubmitting(true);
      const response = await checkoutStorefrontOrder({
        customer,
        items: cartItems.map((item) => ({
          productId: item.product._id,
          quantity: item.quantity,
        })),
      });

      setOrderResult(response.data);
      setCartItems([]);
      setMessage(response.message || 'Order confirmed.');
      await loadProducts();
      if (selectedProduct) {
        const detail = await fetchStorefrontProduct(selectedProduct._id);
        setSelectedProduct(detail.data);
      }
    } catch (requestError) {
      const unavailable = requestError.data?.unavailableItems;
      setError(unavailable?.length
        ? `${requestError.message} ${unavailable.map((item) => `${item.productName || item.productId}: ${item.availableStock} available`).join('; ')}`
        : requestError.message);
      await loadProducts();
      if (selectedProduct) {
        const detail = await fetchStorefrontProduct(selectedProduct._id);
        setSelectedProduct(detail.data);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="storefront-workflow" className="rounded-md border border-line bg-white shadow-panel">
      <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 text-teal" />
          <div>
            <h2 className="text-base font-semibold text-ink">Storefront &amp; Inventory Verification</h2>
            <p className="text-sm text-slate-500">Workflow 2 - Catalogue, cart, stock validation, and warehouse allocation</p>
          </div>
        </div>
        <button
          className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-line px-3 text-sm font-medium transition hover:border-teal hover:text-teal"
          type="button"
          onClick={loadProducts}
        >
          <RefreshCw className={`h-4 w-4 ${isLoadingProducts ? 'animate-spin' : ''}`} />
          Refresh Stock
        </button>
      </div>

      <div className="border-b border-line px-4 py-4 sm:px-6">
        <label className="relative block max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="h-10 w-full rounded-md border border-line pl-9 pr-3 text-sm outline-none transition focus:border-teal focus:ring-2 focus:ring-teal/10"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search products, SKU, or category"
          />
        </label>
      </div>

      <div className="px-4 sm:px-6">
        {error ? (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}
        {message ? (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{message}</span>
          </div>
        ) : null}
      </div>

      <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_360px] sm:p-6">
        <div className="space-y-4">
          <ProductCatalogue
            products={products}
            isLoading={isLoadingProducts}
            selectedProductId={selectedProduct?._id}
            onSelectProduct={handleSelectProduct}
            onAddToCart={handleAddToCart}
          />
          <ProductDetails
            product={selectedProduct}
            isLoading={isLoadingDetails}
            onAddToCart={handleAddToCart}
          />
        </div>

        <div className="space-y-4">
          <CartPanel
            cartItems={cartItems}
            products={products}
            onChangeQuantity={handleChangeQuantity}
            onRemoveItem={handleRemoveItem}
          />
          <CheckoutPanel
            cartItems={cartItems}
            customer={customer}
            isSubmitting={isSubmitting}
            orderResult={orderResult}
            onCustomerChange={handleCustomerChange}
            onCheckout={handleCheckout}
          />
        </div>
      </div>
    </section>
  );
}

export default StorefrontWorkflow;
