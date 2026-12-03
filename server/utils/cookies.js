const env = require("../config/env");
const {
  REFRESH_COOKIE_NAME,
  OAUTH_STATE_COOKIE_NAME,
  REFRESH_PERSISTENT_MS,
  OAUTH_STATE_TTL_MS,
} = require("../constants/auth");

const parseCookies = (cookieHeader = "") => {
  const out = {};
  if (typeof cookieHeader !== "string" || !cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
};

const isSecureRequest = (req) =>
  Boolean(
    req?.secure ||
      req?.headers?.["x-forwarded-proto"] === "https" ||
      env.isProduction
  );

const cookieBaseOptions = (req, path = "/api/auth") => {
  const secure = isSecureRequest(req);
  return {
    httpOnly: true,
    secure,
    sameSite: secure ? "none" : "lax",
    path,
  };
};

const setRefreshCookie = (req, res, rawToken, { persistent = true } = {}) => {
  const opts = cookieBaseOptions(req);
  if (persistent) opts.maxAge = REFRESH_PERSISTENT_MS;
  res.cookie(REFRESH_COOKIE_NAME, rawToken, opts);
};

const clearRefreshCookie = (req, res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, cookieBaseOptions(req));
};

const setOAuthStateCookie = (req, res, state) => {
  const secure = isSecureRequest(req);
  // SameSite=Lax allows the top-level GET redirect returning from Google OAuth to include the state cookie.
  res.cookie(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: OAUTH_STATE_TTL_MS,
  });
};

const clearOAuthStateCookie = (req, res) => {
  const secure = isSecureRequest(req);
  res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/api/auth/google",
  });
};

module.exports = {
  parseCookies,
  isSecureRequest,
  setRefreshCookie,
  clearRefreshCookie,
  setOAuthStateCookie,
  clearOAuthStateCookie,
};
