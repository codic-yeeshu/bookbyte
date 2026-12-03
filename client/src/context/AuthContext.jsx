import React, { createContext, useState, useEffect, useContext } from 'react';
import { getUserInformation } from '../api/auth';
import { getStoredToken } from '../utils/token';
import { setThemePreference } from '../utils/themeUtils';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(getStoredToken);
  const [loading, setLoading] = useState(true);

  const isAuthenticated = !!token;

  useEffect(() => {
    const initAuth = async () => {
      if (token) {
        try {
          // Set authorization header for the initial request
          const data = await getUserInformation();
          setUser(data);
          if (data?.preferences?.theme) {
            setThemePreference(data.preferences.theme);
          }
        } catch (error) {
          console.error("Auth initialization failed:", error);
          logout();
        }
      }
      setLoading(false);
    };

    initAuth();
  }, [token]);

  const login = async (newToken, userData, { remember = true } = {}) => {
    (remember ? localStorage : sessionStorage).setItem('token', newToken);
    setToken(newToken);
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('token');
    sessionStorage.removeItem('token');
    setToken(null);
    setUser(null);
  };

  const register = async (newToken, userData) => {
    localStorage.setItem('token', newToken);
    setToken(newToken);
    setUser(userData);
  };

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
    register,
    setUser,
    setUserCart,
    addToUserFavourites,
    removeFromUserFavourites
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export default AuthContext;
