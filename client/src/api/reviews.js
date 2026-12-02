import api from './axios';

export const getBookReviews = async (bookOrId, params = {}) => {
  const bookId = typeof bookOrId === 'string' ? bookOrId : bookOrId?._id;
  const response = await api.get(`/book/${bookId}/reviews`, { params });
  return response.data;
};

export const createReview = async (bookId, payload) => {
  const response = await api.post(`/book/${bookId}/reviews`, payload);
  return response.data;
};

export const updateReview = async (reviewId, payload) => {
  const response = await api.put(`/review/${reviewId}`, payload);
  return response.data;
};

export const deleteReview = async (reviewId) => {
  const response = await api.delete(`/review/${reviewId}`);
  return response.data;
};
