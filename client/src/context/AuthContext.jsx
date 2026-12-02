import React, { createContext, useState, useEffect, useContext } from 'react';
import { getUserInformation } from '../api/auth';
import api from '../api/axios';
import { getStoredToken } from '../utils/token';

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

  const addToUserCart = (bookId, { format = 'paperback', qty = 1 } = {}) => {
    setUser((prev) => {
      if (!prev) return prev;
      const cart = prev.cart || [];
      const idx = cart.findIndex((item) => {
        const id = typeof item === 'string' ? item : (item?.book?._id || item?.book);
        const fmt = typeof item === 'string' ? 'paperback' : (item?.format || 'paperback');
        return id === bookId && fmt === format;
      });
      if (idx >= 0) {
        const next = [...cart];
        const cur = next[idx];
        next[idx] = typeof cur === 'string'
          ? { book: cur, format, qty: 1 + qty, selected: true }
          : { ...cur, qty: (cur.qty || 1) + qty, selected: true };
        return { ...prev, cart: next };
      }
      return { ...prev, cart: [...cart, { book: bookId, format, qty, selected: true }] };
    });
  };

  const removeFromUserCart = (idOrLineId) => {
    setUser((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        cart: (prev.cart || []).filter((item) => {
          if (typeof item === 'string') return item !== idOrLineId;
          const bookId = item?.book?._id || item?.book;
          return item?._id !== idOrLineId && bookId !== idOrLineId;
        }),
      };
    });
  };

  const addToUserFavourites = (id) => {
    if (user) setUser({ ...user, favourites: [...(user.favourites || []), id] });
  };

  const removeFromUserFavourites = (id) => {
    if (user) setUser({ ...user, favourites: (user.favourites || []).filter(item => item !== id) });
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
    addToUserCart,
    removeFromUserCart,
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
