import api from './axios';

export const getCollections = async () => {
  const response = await api.get('/collections');
  return response.data;
};

export const getCollectionBySlug = async (slug, { page = 1, limit = 24 } = {}) => {
  const response = await api.get(`/collections/${encodeURIComponent(slug)}`, {
    params: { page, limit },
  });
  return response.data;
};

export const createCollection = async (payload) => {
  const response = await api.post('/collections', payload);
  return response.data;
};

export const updateCollection = async (id, payload) => {
  const response = await api.put(`/collections/${id}`, payload);
  return response.data;
};

export const deleteCollection = async (id) => {
  const response = await api.delete(`/collections/${id}`);
  return response.data;
};
