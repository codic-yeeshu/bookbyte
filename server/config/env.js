const DEFAULT_CLIENT_ORIGIN = "http://localhost:5173";
const DEFAULT_EMAIL_FROM = "BookByte <no-reply@bookbyte.app>";

const GOOGLE_OAUTH_URLS = {
  authorize: "https://accounts.google.com/o/oauth2/v2/auth",
  token: "https://oauth2.googleapis.com/token",
  userinfo: "https://openidconnect.googleapis.com/v1/userinfo",
};

const RESEND_API_URL = "https://api.resend.com/emails";

const env = {
  get port() {
    return process.env.PORT;
  },
  get jwtSecret() {
    return process.env.JWT_SECRET;
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  get clientUrls() {
    return (process.env.CLIENT_URL || "")
      .split(",")
      .map((s) => s.trim().replace(/\/+$/, ""))
      .filter(Boolean);
  },
  get serverUrl() {
    return (process.env.SERVER_URL || "").trim().replace(/\/+$/, "");
  },
  get google() {
    return {
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    };
  },
  get mailer() {
    return {
      resendApiKey: process.env.RESEND_API_KEY || "",
      from: process.env.EMAIL_FROM || DEFAULT_EMAIL_FROM,
    };
  },
  defaultClientOrigin: DEFAULT_CLIENT_ORIGIN,
  googleOAuthUrls: GOOGLE_OAUTH_URLS,
  resendApiUrl: RESEND_API_URL,
};

module.exports = env;
