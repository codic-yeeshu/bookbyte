const test = require("node:test");
const assert = require("node:assert/strict");
const {
  hashToken,
  buildBaseHandle,
  getClientOrigin,
  validateSignUpPayload,
  validateSignInPayload,
  validateResetPasswordPayload,
} = require("../controllers/auth");
const { parseCookies } = require("../utils/cookies");
const { createRateLimiter } = require("../middlewares/rateLimit");

test("validateSignUpPayload enforces email, 8+ char password, name, and favouriteGenres", () => {
  const ok = validateSignUpPayload({
    name: "  Ananya Rao  ",
    email: "Ananya@Example.COM",
    password: "password123",
    favouriteGenres: ["Fiction", "fiction", "sci-fi"],
    newsletter: true,
  });
  assert.equal(ok.error, undefined);
  assert.equal(ok.fields.name, "Ananya Rao");
  assert.equal(ok.fields.email, "ananya@example.com");
  assert.equal(ok.fields.username, null);
  assert.deepEqual(ok.fields.favouriteGenres, ["fiction", "sci-fi"]);
  assert.equal(ok.fields.newsletter, true);
  assert.equal(ok.fields.address, "");

  assert.ok(validateSignUpPayload({ name: "A", email: "bad-email", password: "password123" }).error);
  assert.ok(validateSignUpPayload({ name: "A", email: "a@b.co", password: "short77" }).error);
  assert.ok(validateSignUpPayload({ email: "a@b.co", password: "password123" }).error);
  assert.ok(
    validateSignUpPayload({
      name: "A",
      email: "a@b.co",
      password: "password123",
      favouriteGenres: "fiction",
    }).error
  );

  // Legacy username-only caller still works
  const legacy = validateSignUpPayload({
    username: "reader1",
    email: "r@example.com",
    password: "password123",
  });
  assert.equal(legacy.error, undefined);
  assert.equal(legacy.fields.name, "reader1");
  assert.equal(legacy.fields.username, "reader1");
});

test("validateSignInPayload accepts email or username and defaults remember=true", () => {
  const byEmail = validateSignInPayload({
    email: "  USER@Example.com ",
    password: "password123",
    remember: false,
  });
  assert.equal(byEmail.error, undefined);
  assert.equal(byEmail.fields.email, "user@example.com");
  assert.equal(byEmail.fields.remember, false);

  const byUser = validateSignInPayload({ username: "reader1", password: "password123" });
  assert.equal(byUser.error, undefined);
  assert.equal(byUser.fields.username, "reader1");
  assert.equal(byUser.fields.remember, true);

  assert.ok(validateSignInPayload({ password: "password123" }).error);
  assert.ok(validateSignInPayload({ email: "a@b.co" }).error);
});

test("validateResetPasswordPayload checks token and 8-char password minimum", () => {
  assert.equal(
    validateResetPasswordPayload({ token: "abc123", password: "newpassword1" }).error,
    undefined
  );
  assert.ok(validateResetPasswordPayload({ token: "", password: "newpassword1" }).error);
  assert.ok(validateResetPasswordPayload({ token: "abc123", password: "short" }).error);
});

test("buildBaseHandle and hashToken produce deterministic normalized values", () => {
  assert.equal(buildBaseHandle("Ananya Rao", "a@example.com"), "ananya-rao");
  assert.equal(buildBaseHandle("Li", "li@example.com"), "li-reader");
  assert.equal(hashToken("secret").length, 64);
  assert.equal(hashToken("secret"), hashToken("secret"));
  assert.notEqual(hashToken("secret"), hashToken("other"));
});

test("getClientOrigin rejects untrusted Origin headers to prevent link poisoning", () => {
  const prev = process.env.CLIENT_URL;
  delete process.env.CLIENT_URL;
  assert.equal(getClientOrigin({ headers: { origin: "https://evil.example" } }), "http://localhost:5173");
  assert.equal(getClientOrigin({ headers: { origin: "http://localhost:5174" } }), "http://localhost:5174");

  process.env.CLIENT_URL = "https://bookbyte.app, https://staging.bookbyte.app";
  assert.equal(getClientOrigin({ headers: { origin: "https://evil.example" } }), "https://bookbyte.app");
  assert.equal(
    getClientOrigin({ headers: { origin: "https://staging.bookbyte.app" } }),
    "https://staging.bookbyte.app"
  );
  if (prev === undefined) delete process.env.CLIENT_URL;
  else process.env.CLIENT_URL = prev;
});

test("parseCookies extracts encoded cookie pairs safely", () => {
  assert.deepEqual(parseCookies(""), {});
  assert.deepEqual(parseCookies("bb_refresh=abc%20123; theme=dark"), {
    bb_refresh: "abc 123",
    theme: "dark",
  });
});

test("createRateLimiter allows requests within quota and returns 429 when exceeded", () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2, keyPrefix: "test" });
  const makeRes = () => {
    const headers = {};
    return {
      statusCode: 200,
      body: null,
      headers,
      setHeader(k, v) { headers[k] = v; },
      status(code) { this.statusCode = code; return this; },
      json(payload) { this.body = payload; return this; },
    };
  };

  let passed = 0;
  const reqA = { ip: "1.2.3.4" };
  limiter(reqA, makeRes(), () => { passed++; });
  limiter(reqA, makeRes(), () => { passed++; });
  assert.equal(passed, 2);

  const blockedRes = makeRes();
  limiter(reqA, blockedRes, () => { passed++; });
  assert.equal(passed, 2);
  assert.equal(blockedRes.statusCode, 429);
  assert.ok(Number(blockedRes.headers["Retry-After"]) >= 1);

  // Separate IP is unaffected
  const reqB = { ip: "5.6.7.8" };
  limiter(reqB, makeRes(), () => { passed++; });
  assert.equal(passed, 3);
});
