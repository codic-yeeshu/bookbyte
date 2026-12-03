import api from './axios';

export const getUserInfo = async () => {
  const response = await api.get('/user/get-user-information');
  return response.data;
};

export const getUserStats = async () => {
  const response = await api.get('/user/stats');
  return response.data;
};

export const updateAddress = async (address) => {
  const response = await api.put('/user/update-address', { address });
  return response.data;
};

export const updateProfile = async (payload) => {
  const response = await api.patch('/user/me', payload);
  return response.data;
};

export const changePassword = async ({ currentPassword, newPassword }) => {
  const response = await api.put('/user/me/password', { currentPassword, newPassword });
  return response.data;
};

export const getAddresses = async () => {
  const response = await api.get('/user/me/addresses');
  return response.data;
};

export const addAddress = async (payload) => {
  const response = await api.post('/user/me/addresses', payload);
  return response.data;
};

export const updateAddressById = async (addressId, payload) => {
  const response = await api.patch(`/user/me/addresses/${addressId}`, payload);
  return response.data;
};

export const deleteAddress = async (addressId) => {
  const response = await api.delete(`/user/me/addresses/${addressId}`);
  return response.data;
};

export const getPaymentMethods = async () => {
  const response = await api.get('/user/me/payment-methods');
  return response.data;
};

export const addPaymentMethod = async (payload) => {
  const response = await api.post('/user/me/payment-methods', payload);
  return response.data;
};

export const deletePaymentMethod = async (methodId) => {
  const response = await api.delete(`/user/me/payment-methods/${methodId}`);
  return response.data;
};

export const updatePreferences = async (payload) => {
  const response = await api.patch('/user/me/preferences', payload);
  return response.data;
};
