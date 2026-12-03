const { Router } = require("express");
const { createRateLimiter } = require("../middlewares/rateLimit");
const {
  signUp,
  signIn,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  requestMagicLink,
  verifyMagicLink,
  startGoogleAuth,
  handleGoogleCallback,
} = require("../controllers/auth");

const authRouter = Router();

const signInLimiter = createRateLimiter({ keyPrefix: "auth:sign-in" });
const signUpLimiter = createRateLimiter({ keyPrefix: "auth:sign-up", max: 10 });
const forgotLimiter = createRateLimiter({ keyPrefix: "auth:forgot", max: 8 });
const resetLimiter = createRateLimiter({ keyPrefix: "auth:reset", max: 10 });
const magicLimiter = createRateLimiter({ keyPrefix: "auth:magic", max: 8 });

authRouter.post("/sign-up", signUpLimiter, signUp);
authRouter.post("/sign-in", signInLimiter, signIn);
authRouter.post("/refresh", refresh);
authRouter.post("/logout", logout);

authRouter.post("/forgot-password", forgotLimiter, forgotPassword);
authRouter.post("/reset-password", resetLimiter, resetPassword);

authRouter.post("/magic-link", magicLimiter, requestMagicLink);
authRouter.get("/magic-link/:token", verifyMagicLink);

authRouter.get("/google", startGoogleAuth);
authRouter.get("/google/callback", handleGoogleCallback);

module.exports = { authRouter };
