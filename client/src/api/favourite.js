import api from './axios';

export const addBookToFavourite = async (bookId, list) => {
  const response = await api.put('/favourite/add-book-to-favourite', {
    bookId,
    ...(list && { list }),
  });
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

export const updateFavouriteList = async (bookId, list) => {
  const response = await api.patch(`/favourite/${bookId}`, { list });
  return response.data;
};

export const moveFavouriteToBag = async (bookId, { format, qty } = {}) => {
  const response = await api.post(`/favourite/${bookId}/move-to-bag`, {
    ...(format && { format }),
    ...(qty !== undefined && { qty }),
  });
  return response.data;
};
