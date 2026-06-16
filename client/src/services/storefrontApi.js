const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

const parseResponse = async (response, fallbackMessage) => {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(data.message || fallbackMessage);
    error.data = data;
    throw error;
  }

  return data;
};

export const fetchStorefrontProducts = async ({ category = '', search = '', limit = 50 } = {}) => {
  const params = new URLSearchParams();
  if (category) params.set('category', category);
  if (search) params.set('search', search);
  if (limit) params.set('limit', String(limit));

  const query = params.toString() ? `?${params.toString()}` : '';
  const response = await fetch(`${API_BASE_URL}/api/storefront/products${query}`);
  return parseResponse(response, 'Failed to fetch storefront products.');
};

export const fetchStorefrontProduct = async (productId) => {
  const response = await fetch(`${API_BASE_URL}/api/storefront/products/${productId}`);
  return parseResponse(response, 'Failed to fetch storefront product.');
};

export const checkoutStorefrontOrder = async (payload) => {
  const response = await fetch(`${API_BASE_URL}/api/storefront/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse(response, 'Failed to confirm checkout.');
};
