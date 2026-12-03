import api from './axios';

export const getJournal = async ({ kind, page = 1, limit = 12 } = {}) => {
  const params = { page, limit };
  if (kind && kind !== 'all') params.kind = kind;
  const response = await api.get('/journal', { params });
  return response.data;
};

export const getJournalPost = async (slug) => {
  const response = await api.get(`/journal/${encodeURIComponent(slug)}`);
  return response.data;
};
