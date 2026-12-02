import api from './axios';

export const getAlsoShelved = async (bookOrId, limit = 6) => {
  const bookId = typeof bookOrId === 'string' ? bookOrId : bookOrId?._id;
  const response = await api.get(`/book/${bookId}/also-shelved`, { params: { limit } });
  return response.data;
};

export const FINDER_LENGTHS = [
  { value: 'weekend', label: 'A weekend', note: 'Under 300 pages' },
  { value: 'weeks', label: 'A few weeks', note: '300–600 pages' },
  { value: 'long', label: 'A long companion', note: '600+ pages' },
];

export const findBooks = async ({ genres = [], authors = [], format = '', length = null } = {}) => {
  const response = await api.post('/recommendations/finder', {
    genres,
    authors,
    format: format || 'either',
    length: length || null,
  });
  return response.data;
};
