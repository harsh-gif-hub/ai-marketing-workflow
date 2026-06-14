const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export const fetchProcurementHealth = async () => {
  const response = await fetch(`${API_BASE_URL}/api/procurement/health`);
  if (!response.ok) throw new Error('Failed to reach procurement service');
  return response.json();
};

export const fetchInventory = async () => {
  const response = await fetch(`${API_BASE_URL}/api/procurement/inventory`);
  if (!response.ok) throw new Error('Failed to fetch inventory');
  return response.json();
};

export const fetchProcurementAlerts = async (urgency) => {
  const params = urgency ? `?urgency=${urgency}` : '';
  const response = await fetch(`${API_BASE_URL}/api/procurement/alerts${params}`);
  if (!response.ok) throw new Error('Failed to fetch procurement alerts');
  return response.json();
};

export const forecastProduct = async (productId, forceFallback = false) => {
  const query = forceFallback ? '?forceFallback=true' : '';
  const response = await fetch(`${API_BASE_URL}/api/procurement/forecast/${productId}${query}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
  if (!response.ok) throw new Error('Forecast request failed');
  return response.json();
};

export const forecastAll = async () => {
  const response = await fetch(`${API_BASE_URL}/api/procurement/forecast-all`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }
  });
  if (!response.ok) throw new Error('Bulk forecast request failed');
  return response.json();
};
