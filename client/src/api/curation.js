import api from './axios';
import { getBestsellers, getComingSoon } from './books';

export const getLandingCuration = async () => {
  const response = await api.get('/curation/landing');
  return response.data;
};

export const getPicks = async (params = {}) => {
  const response = await api.get('/curation/picks', { params });
  return response.data;
};

export const createPick = async (pickData) => {
  const response = await api.post('/curation/picks', pickData);
  return response.data;
};

export const updatePick = async (id, pickData) => {
  const response = await api.put(`/curation/picks/${id}`, pickData);
  return response.data;
};

export const deletePick = async (id) => {
  const response = await api.delete(`/curation/picks/${id}`);
  return response.data;
};

export const getNewAndNotable = async ({ period = 'week' } = {}) => {
  const [picksRes, bestsellersRes, comingSoonRes] = await Promise.allSettled([
    getPicks({ type: 'new-notable', active: true }),
    getBestsellers({ period, limit: 6 }),
    getComingSoon({ limit: 12 }),
  ]);

  const picks = picksRes.status === 'fulfilled' ? picksRes.value?.data || [] : [];
  const bestsellers = bestsellersRes.status === 'fulfilled' ? bestsellersRes.value?.data || [] : [];
  const comingSoon = comingSoonRes.status === 'fulfilled' ? comingSoonRes.value?.data || [] : [];

  let featured = null;
  if (picks[0]?.book) {
    const pick = picks[0];
    featured = {
      book: pick.book,
      label: pick.label || 'Out this week',
      subtitle: pick.subtitle || pick.book.subtitle || '',
      blurb: pick.quote || pick.notes || pick.book.desc || '',
    };
  } else if (bestsellers[0]?.book) {
    const top = bestsellers[0].book;
    featured = {
      book: top,
      label: 'Out this week',
      subtitle: top.subtitle || '',
      blurb: top.desc || '',
    };
  }

  return { status: 'Success', data: { featured, bestsellers, comingSoon } };
};
