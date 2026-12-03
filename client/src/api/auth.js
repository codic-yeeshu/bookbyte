import api from './axios';
import { CONFIG } from '../config';

export const signUp = async (userData) => {
  const response = await api.post('/auth/sign-up', userData);
  return response.data;
};

export const signIn = async (credentials) => {
  const response = await api.post('/auth/sign-in', credentials);
  return response.data;
};

export const refreshSession = async () => {
  const response = await api.post('/auth/refresh');
  return response.data;
};

export const logoutSession = async () => {
  const response = await api.post('/auth/logout');
  return response.data;
};

export const getUserInformation = async (headers) => {
  const response = await api.get('/user/get-user-information', { headers });
  return response.data;
};

export const requestPasswordReset = async (email) => {
  const response = await api.post('/auth/forgot-password', { email });
  return response.data;
};

export const resetPassword = async ({ token, password }) => {
  const response = await api.post('/auth/reset-password', { token, password });
  return response.data;
};

export const requestMagicLink = async (email) => {
  const response = await api.post('/auth/magic-link', { email });
  return response.data;
};

export const verifyMagicLink = async (token) => {
  const response = await api.get(`/auth/magic-link/${encodeURIComponent(token)}`);
  return response.data;
};

export const getGoogleAuthUrl = () => `${CONFIG.API_URL}/auth/google`;
