const MIN_PASSWORD_LENGTH = 8;
const MAX_FAVOURITE_GENRES = 20;

const ACCESS_TOKEN_TTL = "15m";
const REFRESH_PERSISTENT_MS = 30 * 24 * 60 * 60 * 1000;
const REFRESH_SESSION_MS = 24 * 60 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const MAGIC_LINK_TTL_MS = 15 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

const REFRESH_COOKIE_NAME = "bb_refresh";
const OAUTH_STATE_COOKIE_NAME = "bb_oauth_state";

const AUTH_TOKEN_TYPE_LIST = ["password-reset", "magic-link"];
const AUTH_TOKEN_TYPES = new Set(AUTH_TOKEN_TYPE_LIST);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 15;

// Precomputed dummy bcrypt hash so unknown-account sign-in takes similar time to wrong password.
const DUMMY_BCRYPT_HASH =
  "$2b$10$CwTycUXWue0Thq9StjUM0uJ8l4aY6S2c8c1M4Q0G/5k7eP3K5v6aW";

module.exports = {
  MIN_PASSWORD_LENGTH,
  MAX_FAVOURITE_GENRES,
  ACCESS_TOKEN_TTL,
  REFRESH_PERSISTENT_MS,
  REFRESH_SESSION_MS,
  RESET_TOKEN_TTL_MS,
  MAGIC_LINK_TTL_MS,
  OAUTH_STATE_TTL_MS,
  REFRESH_COOKIE_NAME,
  OAUTH_STATE_COOKIE_NAME,
  AUTH_TOKEN_TYPE_LIST,
  AUTH_TOKEN_TYPES,
  EMAIL_RE,
  LOCAL_ORIGIN_RE,
  RATE_LIMIT_WINDOW_MS,
  RATE_LIMIT_MAX_ATTEMPTS,
  DUMMY_BCRYPT_HASH,
};
