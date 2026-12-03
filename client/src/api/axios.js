import axios from 'axios';
import { CONFIG } from '../config';
import { getStoredToken, setAccessToken, clearAccessToken } from '../utils/token';

const api = axios.create({
  baseURL: CONFIG.API_URL,
  withCredentials: true,
});

let refreshPromise = null;
let onSessionExpired = null;

export const setSessionExpiredHandler = (fn) => {
  onSessionExpired = fn;
};

const refreshAccessToken = () => {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${CONFIG.API_URL}/auth/refresh`, {}, { withCredentials: true })
      .then((res) => {
        const token = res.data?.token;
        if (!token) throw new Error('Missing access token');
        setAccessToken(token);
        return token;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

api.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const isAuthRoute = typeof original?.url === 'string' && original.url.startsWith('/auth/');

    if (error.response?.status === 401 && original && !original._retry && !isAuthRoute) {
      original._retry = true;
      try {
        const newToken = await refreshAccessToken();
        original.headers = original.headers || {};
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      } catch {
        clearAccessToken();
        if (onSessionExpired) onSessionExpired();
      }
    }
    return Promise.reject(error);
  }
);

export default api;
