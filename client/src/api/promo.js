import api from './axios';

export const applyPromo = async (code) => {
  const response = await api.post('/cart/promo', { code });
  return response.data;
};

export const removePromo = async () => {
  const response = await api.delete('/cart/promo');
  return response.data;
};
