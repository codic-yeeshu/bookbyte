import api from './axios';

export const getGenres = async () => {
  const response = await api.get('/genre');
  return response.data;
};

export const createGenre = async (genreData) => {
  const response = await api.post('/genre', genreData);
  return response.data;
};

export const updateGenre = async (id, genreData) => {
  const response = await api.put(`/genre/${id}`, genreData);
  return response.data;
};

export const deleteGenre = async (id) => {
  const response = await api.delete(`/genre/${id}`);
  return response.data;
};
