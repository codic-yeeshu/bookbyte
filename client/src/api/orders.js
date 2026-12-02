import api from './axios';

// Admin specific APIs
export const getAllOrders = async () => {
  const response = await api.get('/order/get-all-orders');
  return response.data;
};

export const updateOrderStatus = async (orderId, status) => {
  const response = await api.put(`/order/update-status/${orderId}`, { status });
  return response.data;
};

// User APIs
export const placeOrder = async (payload = {}) => {
  const response = await api.post('/order', payload);
  return response.data;
};

export const getOrders = async ({ page = 1, limit = 10 } = {}) => {
  const response = await api.get('/order', { params: { page, limit } });
  return response.data;
};

export const getOrderByNumber = async (number) => {
  const response = await api.get(`/order/${encodeURIComponent(number)}`);
  return response.data;
};

export const getRecentOrders = async ({ page = 1, limit = 5 } = {}) => {
  const res = await getOrders({ page, limit });
  const data = (res.data || []).map((o) => ({
    ...o,
    titles: (o.items || []).map((i) => i.title),
  }));
  return { data, total: res.total ?? data.length };
};
