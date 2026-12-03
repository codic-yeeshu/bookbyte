const { RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX_ATTEMPTS } = require("../constants/auth");

// shortcut: in-memory per-process rate limit, move to Redis if scaling beyond one instance.
const createRateLimiter = ({
  windowMs = RATE_LIMIT_WINDOW_MS,
  max = RATE_LIMIT_MAX_ATTEMPTS,
  keyPrefix = "default",
} = {}) => {
  const hits = new Map();
  let lastCleanup = Date.now();

  const prune = (now) => {
    if (now - lastCleanup < windowMs) return;
    lastCleanup = now;
    for (const [key, entry] of hits) {
      if (now >= entry.resetAt) hits.delete(key);
    }
  };

  return (req, res, next) => {
    const now = Date.now();
    prune(now);

    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const key = `${keyPrefix}:${ip}`;
    const entry = hits.get(key);

    if (!entry || now >= entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({
        message: "Too many attempts. Please wait a few minutes and try again.",
      });
    }

    entry.count += 1;
    return next();
  };
};

module.exports = { createRateLimiter };
