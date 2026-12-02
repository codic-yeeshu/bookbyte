import api from './axios';

export const getCart = async () => {
  const response = await api.get('/cart');
  return response.data;
};

export const addToCart = async ({ bookId, format, qty = 1 }) => {
  const response = await api.put('/cart/add', { bookId, ...(format && { format }), qty });
  return response.data;
};

export const updateCartLine = async (lineId, patch) => {
  const response = await api.patch(`/cart/line/${lineId}`, patch);
  return response.data;
};

export const deleteCartLine = async (lineId) => {
  const response = await api.delete(`/cart/line/${lineId}`);
  return response.data;
};

export const selectAllCart = async (selected) => {
  const response = await api.patch('/cart/select-all', { selected });
  return response.data;
};

// Favourite APIs integrated here as they are similar and relatively small
export const addBookToFavourite = async (bookId) => {
  const response = await api.put('/favourite/add-book-to-favourite', { bookId });
  return response.data;
};

export const removeBookFromFavourite = async (bookId) => {
  const response = await api.put('/favourite/remove-book-from-favourite', { bookId });
  return response.data;
};

export const getFavouriteBooks = async () => {
  const response = await api.get('/favourite/get-favourite-books');
  return response.data;
};
