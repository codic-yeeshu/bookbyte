import api from './axios';
import { NEW_AND_NOTABLE } from '../mocks/newNotable';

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

// TODO(#21): replace bestsellers and comingSoon mocks once those endpoints exist.
export const getNewAndNotable = async () => {
  let featured = NEW_AND_NOTABLE.featured;
  try {
    const { data = [] } = await getPicks({ type: 'new-notable', active: true });
    if (data[0]?.book) {
      const pick = data[0];
      featured = {
        book: pick.book,
        label: pick.label || 'Out this week',
        subtitle: pick.subtitle || pick.book.subtitle || '',
        blurb: pick.quote || pick.notes || pick.book.desc || '',
      };
    }
  } catch {
    // keep fallback featured card if picks cannot be loaded
  }
  return { status: 'Success', data: { ...NEW_AND_NOTABLE, featured } };
};
