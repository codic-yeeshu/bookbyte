// Short-lived access token lives in memory only; refresh sessions are stored in an httpOnly cookie.
let accessToken = null;

export const getStoredToken = () => accessToken;

export const setAccessToken = (token) => {
  accessToken = token || null;
};

export const clearAccessToken = () => {
  accessToken = null;
};
