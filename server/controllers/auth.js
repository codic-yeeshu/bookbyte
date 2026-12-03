const crypto = require("crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const env = require("../config/env");
const User = require("../models/user");
const Session = require("../models/session");
const AuthToken = require("../models/authToken");
const NewsletterSubscriber = require("../models/newsletterSubscriber");
const { toSlug } = require("../utils/slug");
const { sendEmail } = require("../utils/mailer");
const { buildPasswordResetEmail, buildMagicLinkEmail } = require("../utils/emailTemplates");
const {
  parseCookies,
  setRefreshCookie,
  clearRefreshCookie,
  setOAuthStateCookie,
  clearOAuthStateCookie,
} = require("../utils/cookies");
const {
  MIN_PASSWORD_LENGTH,
  MAX_FAVOURITE_GENRES,
  ACCESS_TOKEN_TTL,
  REFRESH_PERSISTENT_MS,
  REFRESH_SESSION_MS,
  RESET_TOKEN_TTL_MS,
  MAGIC_LINK_TTL_MS,
  REFRESH_COOKIE_NAME,
  OAUTH_STATE_COOKIE_NAME,
  EMAIL_RE,
  LOCAL_ORIGIN_RE,
  DUMMY_BCRYPT_HASH,
} = require("../constants/auth");

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const hashToken = (raw) => crypto.createHash("sha256").update(String(raw)).digest("hex");

const generateRawToken = () => crypto.randomBytes(32).toString("hex");

const timingSafeEqualStr = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};

const getClientOrigin = (req) => {
  const configured = env.clientUrls;
  const reqOrigin =
    typeof req?.headers?.origin === "string"
      ? req.headers.origin.trim().replace(/\/+$/, "")
      : "";

  if (configured.length > 0) {
    return configured.includes(reqOrigin) ? reqOrigin : configured[0];
  }
  if (LOCAL_ORIGIN_RE.test(reqOrigin)) {
    return reqOrigin;
  }
  return env.defaultClientOrigin;
};

const getGoogleRedirectUri = (req) => {
  const base = env.serverUrl || `${req.protocol}://${req.get("host")}`;
  return `${base}/api/auth/google/callback`;
};

const buildBaseHandle = (name = "", email = "") => {
  const fromName = toSlug(name);
  const fromEmail = toSlug(String(email).split("@")[0] || "");
  const base = (fromName || fromEmail || "reader").slice(0, 24);
  return base.length >= 4 ? base : `${base}-reader`;
};

const generateUniqueUsername = async (name, email) => {
  const base = buildBaseHandle(name, email);
  if (!(await User.exists({ username: base }))) return base;
  for (let i = 0; i < 6; i++) {
    const candidate = `${base}-${crypto.randomBytes(2).toString("hex")}`;
    if (!(await User.exists({ username: candidate }))) return candidate;
  }
  return `${base}-${crypto.randomBytes(4).toString("hex")}`;
};

const validateSignUpPayload = (body = {}) => {
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email)) {
    return { error: "Please enter a valid email address" };
  }

  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` };
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return { error: "Full name is required" };
  }
  if (name.length > 80) {
    return { error: "Full name must be 80 characters or fewer" };
  }

  const favouriteGenres = [];
  if (body.favouriteGenres !== undefined) {
    if (!Array.isArray(body.favouriteGenres)) {
      return { error: "favouriteGenres must be an array of genre slugs" };
    }
    const seen = new Set();
    for (const item of body.favouriteGenres) {
      if (typeof item !== "string") continue;
      const slug = toSlug(item);
      if (slug && !seen.has(slug)) {
        seen.add(slug);
        favouriteGenres.push(slug);
        if (favouriteGenres.length >= MAX_FAVOURITE_GENRES) break;
      }
    }
  }

  if (body.newsletter !== undefined && typeof body.newsletter !== "boolean") {
    return { error: "newsletter must be a boolean" };
  }

  const remember = body.remember === undefined ? true : Boolean(body.remember);

  return {
    fields: {
      name,
      email,
      password,
      favouriteGenres,
      newsletter: Boolean(body.newsletter),
      remember,
    },
  };
};

const validateSignInPayload = (body = {}) => {
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return { error: "Email and password are required" };
  }

  return {
    fields: {
      email,
      password,
      remember: body.remember === undefined ? true : Boolean(body.remember),
    },
  };
};

const validateResetPasswordPayload = (body = {}) => {
  const token = typeof body.token === "string" ? body.token.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!token) return { error: "Reset token is required" };
  if (password.length < MIN_PASSWORD_LENGTH) {
    return { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` };
  }
  return { fields: { token, password } };
};

const signAccessToken = (user) =>
  jwt.sign(
    {
      name: user.name || user.username,
      role: user.role,
      id: user._id,
    },
    env.jwtSecret,
    { expiresIn: ACCESS_TOKEN_TTL }
  );

const issueSession = async (req, res, user, { persistent = true } = {}) => {
  const rawRefresh = generateRawToken();
  const ttlMs = persistent ? REFRESH_PERSISTENT_MS : REFRESH_SESSION_MS;
  await Session.create({
    user: user._id,
    tokenHash: hashToken(rawRefresh),
    persistent,
    expiresAt: new Date(Date.now() + ttlMs),
    userAgent: String(req.headers["user-agent"] || "").slice(0, 200),
  });
  setRefreshCookie(req, res, rawRefresh, { persistent });
  return signAccessToken(user);
};

const findUserByEmailCI = (email) =>
  User.findOne({ email: new RegExp(`^${escapeRegex(email)}$`, "i") });

const signUp = async (req, res) => {
  try {
    const { fields, error } = validateSignUpPayload(req.body);
    if (error) return res.status(400).json({ message: error });

    const existingEmail = await findUserByEmailCI(fields.email).select("_id").lean();
    if (existingEmail) {
      return res.status(409).json({ message: "An account with that email already exists" });
    }

    const username = await generateUniqueUsername(fields.name, fields.email);
    const hashPass = await bcrypt.hash(fields.password, 10);

    const newUser = await User.create({
      username,
      name: fields.name,
      email: fields.email,
      password: hashPass,
      favouriteGenres: fields.favouriteGenres,
      preferences: { theme: "system", newsletter: fields.newsletter },
    });

    if (fields.newsletter) {
      NewsletterSubscriber.findOneAndUpdate(
        { email: fields.email },
        { $set: { status: "subscribed", user: newUser._id } },
        { upsert: true }
      ).catch((err) => console.error("Newsletter sync on signUp failed:", err));
    }

    const token = await issueSession(req, res, newUser, { persistent: fields.remember });

    return res.status(201).json({
      message: "SignUp successful",
      id: newUser._id,
      role: newUser.role,
      token,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "An account with that email already exists" });
    }
    console.error("Error in auth controller, signUp:", error);
    return res.status(500).json({ message: "Internal Server error" });
  }
};

const signIn = async (req, res) => {
  try {
    const { fields, error } = validateSignInPayload(req.body);
    if (error) return res.status(400).json({ message: error });

    const existingUser = await findUserByEmailCI(fields.email);
    const hashToCompare = existingUser?.password || DUMMY_BCRYPT_HASH;
    const matches = await bcrypt.compare(fields.password, hashToCompare);

    if (!existingUser || !existingUser.password || !matches) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = await issueSession(req, res, existingUser, { persistent: fields.remember });

    return res.status(200).json({
      message: "Sign In successful",
      id: existingUser._id,
      role: existingUser.role,
      token,
    });
  } catch (error) {
    console.error("Error in auth controller, signIn:", error);
    return res.status(500).json({ message: "Internal Server error" });
  }
};

const refresh = async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const rawRefresh = cookies[REFRESH_COOKIE_NAME];
    if (!rawRefresh) {
      return res.status(401).json({ message: "Session expired. Please sign in again." });
    }

    const now = new Date();
    const oldHash = hashToken(rawRefresh);
    const session = await Session.findOne({
      tokenHash: oldHash,
      revokedAt: null,
      expiresAt: { $gt: now },
    }).lean();

    if (!session) {
      clearRefreshCookie(req, res);
      return res.status(401).json({ message: "Session expired. Please sign in again." });
    }

    const user = await User.findById(session.user).select("_id role name username").lean();
    if (!user) {
      await Session.updateOne({ _id: session._id }, { $set: { revokedAt: now } });
      clearRefreshCookie(req, res);
      return res.status(401).json({ message: "Session expired. Please sign in again." });
    }

    const nextRaw = generateRawToken();
    const nextExpiry = new Date(
      Date.now() + (session.persistent ? REFRESH_PERSISTENT_MS : REFRESH_SESSION_MS)
    );

    const rotated = await Session.findOneAndUpdate(
      { _id: session._id, tokenHash: oldHash, revokedAt: null, expiresAt: { $gt: now } },
      { $set: { tokenHash: hashToken(nextRaw), expiresAt: nextExpiry } }
    );

    if (!rotated) {
      clearRefreshCookie(req, res);
      return res.status(401).json({ message: "Session expired. Please sign in again." });
    }

    setRefreshCookie(req, res, nextRaw, { persistent: session.persistent });
    const token = signAccessToken(user);

    return res.status(200).json({
      id: user._id,
      role: user.role,
      token,
    });
  } catch (error) {
    console.error("Error in auth controller, refresh:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const logout = async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const rawRefresh = cookies[REFRESH_COOKIE_NAME];
    if (rawRefresh) {
      await Session.updateOne(
        { tokenHash: hashToken(rawRefresh), revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
    }
    clearRefreshCookie(req, res);
    return res.status(200).json({ message: "Signed out." });
  } catch (error) {
    console.error("Error in auth controller, logout:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const forgotPassword = async (req, res) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ message: "Please enter a valid email address" });
    }

    const user = await findUserByEmailCI(email).select("_id email name").lean();
    if (user) {
      const now = new Date();
      await AuthToken.updateMany(
        { user: user._id, type: "password-reset", usedAt: null },
        { $set: { usedAt: now } }
      );
      const rawToken = generateRawToken();
      await AuthToken.create({
        user: user._id,
        email: user.email,
        type: "password-reset",
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
      });

      const resetUrl = `${getClientOrigin(req)}/reset-password?token=${rawToken}`;
      await sendEmail({ to: user.email, ...buildPasswordResetEmail({ resetUrl }) });
    }

    return res.status(200).json({
      message: "If an account exists for that email, we've sent a reset link.",
    });
  } catch (error) {
    console.error("Error in auth controller, forgotPassword:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { fields, error } = validateResetPasswordPayload(req.body);
    if (error) return res.status(400).json({ message: error });

    const now = new Date();
    const record = await AuthToken.findOneAndUpdate(
      {
        tokenHash: hashToken(fields.token),
        type: "password-reset",
        usedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { usedAt: now } }
    ).lean();

    if (!record) {
      return res.status(400).json({ message: "This reset link is invalid or has expired." });
    }

    const hashedPassword = await bcrypt.hash(fields.password, 10);
    await Promise.all([
      User.updateOne({ _id: record.user }, { $set: { password: hashedPassword } }),
      Session.updateMany({ user: record.user, revokedAt: null }, { $set: { revokedAt: now } }),
    ]);

    clearRefreshCookie(req, res);
    return res.status(200).json({
      message: "Password updated. You can now sign in with your new password.",
    });
  } catch (error) {
    console.error("Error in auth controller, resetPassword:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const requestMagicLink = async (req, res) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ message: "Please enter a valid email address" });
    }

    const user = await findUserByEmailCI(email).select("_id email").lean();
    if (user) {
      const now = new Date();
      await AuthToken.updateMany(
        { user: user._id, type: "magic-link", usedAt: null },
        { $set: { usedAt: now } }
      );
      const rawToken = generateRawToken();
      await AuthToken.create({
        user: user._id,
        email: user.email,
        type: "magic-link",
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + MAGIC_LINK_TTL_MS),
      });

      const signInUrl = `${getClientOrigin(req)}/auth/magic?token=${rawToken}`;
      await sendEmail({ to: user.email, ...buildMagicLinkEmail({ signInUrl }) });
    }

    return res.status(200).json({
      message: "If an account exists for that email, we've sent a sign-in link.",
    });
  } catch (error) {
    console.error("Error in auth controller, requestMagicLink:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const verifyMagicLink = async (req, res) => {
  try {
    const rawToken = typeof req.params.token === "string" ? req.params.token.trim() : "";
    if (!rawToken) {
      return res.status(400).json({ message: "Sign-in link is invalid or has expired." });
    }

    const now = new Date();
    const record = await AuthToken.findOneAndUpdate(
      {
        tokenHash: hashToken(rawToken),
        type: "magic-link",
        usedAt: null,
        expiresAt: { $gt: now },
      },
      { $set: { usedAt: now } }
    ).lean();

    if (!record) {
      return res.status(400).json({ message: "Sign-in link is invalid or has expired." });
    }

    const user = await User.findById(record.user);
    if (!user) {
      return res.status(404).json({ message: "Account not found." });
    }

    if (!user.emailVerified) {
      user.emailVerified = true;
      await user.save();
    }

    const token = await issueSession(req, res, user, { persistent: true });
    return res.status(200).json({
      message: "Sign In successful",
      id: user._id,
      role: user.role,
      token,
    });
  } catch (error) {
    console.error("Error in auth controller, verifyMagicLink:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const startGoogleAuth = (req, res) => {
  const { clientId, clientSecret } = env.google;
  const clientOrigin = getClientOrigin(req);

  if (!clientId || !clientSecret) {
    if (req.accepts(["html", "json"]) === "json") {
      return res.status(503).json({ message: "Google sign-in is not configured on this server." });
    }
    return res.redirect(`${clientOrigin}/login?error=google_not_configured`);
  }

  const state = generateRawToken();
  setOAuthStateCookie(req, res, state);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getGoogleRedirectUri(req),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });

  return res.redirect(`${env.googleOAuthUrls.authorize}?${params.toString()}`);
};

const handleGoogleCallback = async (req, res) => {
  const clientOrigin = getClientOrigin(req);
  const cookies = parseCookies(req.headers.cookie);
  const expectedState = cookies[OAUTH_STATE_COOKIE_NAME];
  clearOAuthStateCookie(req, res);

  try {
    const { code, state, error: oauthError } = req.query;
    if (oauthError || !code || !state || !timingSafeEqualStr(String(state), String(expectedState || ""))) {
      return res.redirect(`${clientOrigin}/login?error=google_auth_failed`);
    }

    const { clientId, clientSecret } = env.google;
    const tokenRes = await fetch(env.googleOAuthUrls.token, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: getGoogleRedirectUri(req),
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return res.redirect(`${clientOrigin}/login?error=google_auth_failed`);
    }
    const tokens = await tokenRes.json();
    if (!tokens.access_token) {
      return res.redirect(`${clientOrigin}/login?error=google_auth_failed`);
    }

    const profileRes = await fetch(env.googleOAuthUrls.userinfo, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileRes.ok) {
      return res.redirect(`${clientOrigin}/login?error=google_auth_failed`);
    }
    const profile = await profileRes.json();

    const email = typeof profile.email === "string" ? profile.email.trim().toLowerCase() : "";
    const googleId = typeof profile.sub === "string" ? profile.sub : "";
    if (!email || !googleId || profile.email_verified !== true) {
      return res.redirect(`${clientOrigin}/login?error=google_email_unverified`);
    }

    let user = await User.findOne({ googleId });
    if (!user) {
      user = await findUserByEmailCI(email);
    }

    if (user) {
      let dirty = false;
      if (!user.googleId) {
        user.googleId = googleId;
        dirty = true;
      }
      if (!user.emailVerified) {
        user.emailVerified = true;
        dirty = true;
      }
      if (!user.name && profile.name) {
        user.name = String(profile.name).trim().slice(0, 80);
        dirty = true;
      }
      if (dirty) await user.save();
    } else {
      const displayName = String(profile.name || email.split("@")[0]).trim().slice(0, 80);
      const username = await generateUniqueUsername(displayName, email);
      const avatar =
        typeof profile.picture === "string" && /^https:\/\//i.test(profile.picture)
          ? profile.picture
          : undefined;
      user = await User.create({
        username,
        name: displayName,
        email,
        googleId,
        emailVerified: true,
        password: null,
        ...(avatar && { avatar }),
      });
    }

    await issueSession(req, res, user, { persistent: true });
    return res.redirect(`${clientOrigin}/auth/callback`);
  } catch (error) {
    console.error("Error in auth controller, handleGoogleCallback:", error);
    return res.redirect(`${clientOrigin}/login?error=google_auth_failed`);
  }
};

module.exports = {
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
  hashToken,
  buildBaseHandle,
  getClientOrigin,
  validateSignUpPayload,
  validateSignInPayload,
  validateResetPasswordPayload,
};
