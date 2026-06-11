import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
});

export const fetchCampaigns = async () => {
  const response = await api.get('/api/marketing/campaigns');
  return response.data;
};

export const generateCrossSellCampaign = async ({ userId, orderId }) => {
  const response = await api.post('/api/marketing/generate/cross-sell', {
    userId,
    orderId,
  });
  return response.data;
};

export const generateAbandonmentCampaign = async ({ userId, cart }) => {
  const response = await api.post('/api/marketing/generate/abandonment', {
    userId,
    cart,
  });
  return response.data;
};

export const approveAndSendCampaign = async ({ campaignId, approvedBy }) => {
  const response = await api.patch(`/api/marketing/campaigns/${campaignId}/send`, {
    approvedBy,
  });
  return response.data;
};
