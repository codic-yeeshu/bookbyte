import api from './axios';

// Admin specific APIs
export const addBook = async (bookData) => {
  const response = await api.post('/book/add-book', bookData);
  return response.data;
};

export const updateBook = async (bookId, bookData) => {
  const response = await api.put('/book/update-book', bookData, {
    headers: { bookID: bookId }
  });
  return response.data;
};

export const deleteBook = async (bookId) => {
  const response = await api.delete('/book/delete-book', {
    headers: { bookID: bookId }
  });
  return response.data;
};

// Common APIs
export const getAllBooks = async (params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    if (Array.isArray(value)) {
      value.filter(Boolean).forEach((v) => search.append(key, String(v)));
    } else {
      search.set(key, String(value));
    }
  });
  const query = search.toString();
  const response = await api.get(query ? `/book/get-all-books?${query}` : '/book/get-all-books');
  return response.data;
};

export const getRecentBooks = async () => {
  const response = await api.get('/book/get-recent-books');
  return response.data;
};

export const getRandomBooks = async () => {
  const response = await api.get('/book/get-random-books');
  return response.data;
};

export const getBookById = async (bookId) => {
  const response = await api.get(`/book/get-book-by-id/${bookId}`);
  return response.data;
};

export const getBestsellers = async ({ period = 'week', limit = 6 } = {}) => {
  const response = await api.get('/book/bestsellers', { params: { period, limit } });
  return response.data;
};

export const getComingSoon = async ({ limit = 12 } = {}) => {
  const response = await api.get('/book/coming-soon', { params: { limit } });
  return response.data;
};
