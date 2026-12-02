import api from './axios';

export const authorSlug = (name = '') =>
  String(name)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const getAuthors = async () => {
  const response = await api.get('/author');
  return response.data;
};

export const getAuthorBySlug = async (slug) => {
  const response = await api.get(`/author/${encodeURIComponent(slug)}`);
  return response.data;
};

export const createAuthor = async (authorData) => {
  const response = await api.post('/author', authorData);
  return response.data;
};

export const updateAuthor = async (id, authorData) => {
  const response = await api.put(`/author/${id}`, authorData);
  return response.data;
};

export const deleteAuthor = async (id) => {
  const response = await api.delete(`/author/${id}`);
  return response.data;
};
