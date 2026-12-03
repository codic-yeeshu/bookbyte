import React, { createContext, useState, useEffect, useCallback } from 'react';
import { getUserInformation, refreshSession, logoutSession } from '../api/auth';
import { setSessionExpiredHandler } from '../api/axios';
import { setAccessToken, clearAccessToken } from '../utils/token';
import { setThemePreference } from '../utils/themeUtils';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  const isAuthenticated = !!token;

  const clearLocalSession = useCallback(() => {
    clearAccessToken();
    setToken(null);
    setUser(null);
  }, []);

  const hydrateUser = useCallback(async () => {
    const data = await getUserInformation();
    setUser(data);
    if (data?.preferences?.theme) {
      setThemePreference(data.preferences.theme);
    }
    return data;
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(clearLocalSession);
    return () => setSessionExpiredHandler(null);
  }, [clearLocalSession]);

  useEffect(() => {
    let active = true;
    const initAuth = async () => {
      try {
        const res = await refreshSession();
        if (!active) return;
        if (res?.token) {
          setAccessToken(res.token);
          setToken(res.token);
          await hydrateUser();
        }
      } catch {
        if (active) clearLocalSession();
      } finally {
        if (active) setLoading(false);
      }
    };

    initAuth();
    return () => { active = false; };
  }, [clearLocalSession, hydrateUser]);

  const login = useCallback(
    async (newToken, userData) => {
      setAccessToken(newToken);
      setToken(newToken);
      if (userData) setUser((prev) => prev || userData);
      try {
        await hydrateUser();
      } catch (err) {
        console.error('Failed to load user profile after login:', err);
      }
    },
    [hydrateUser]
  );

  const logout = useCallback(() => {
    clearLocalSession();
    logoutSession().catch(() => {});
  }, [clearLocalSession]);

  const setUserCart = (cartLines) => {
    setUser((prev) => (prev ? { ...prev, cart: cartLines } : prev));
  };

  const favBookId = (item) => (typeof item === 'string' ? item : item?.book?._id || item?.book);

  const addToUserFavourites = (id) => {
    setUser((prev) => {
      if (!prev) return prev;
      const list = prev.favourites || [];
      if (list.some((item) => favBookId(item) === id)) return prev;
      return {
        ...prev,
        favourites: [...list, { book: id, savedAt: new Date().toISOString(), list: 'saved' }],
      };
    });
  };

  const removeFromUserFavourites = (id) => {
    setUser((prev) =>
      prev
        ? { ...prev, favourites: (prev.favourites || []).filter((item) => favBookId(item) !== id) }
        : prev
    );
  };

  const value = {
    user,
    token,
    isAuthenticated,
    loading,
    login,
    logout,
    setUser,
    setUserCart,
    addToUserFavourites,
    removeFromUserFavourites,
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export default AuthContext;
