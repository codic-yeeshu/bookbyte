const test = require("node:test");
const assert = require("node:assert/strict");
const {
  extractProfileFields,
  validatePasswordChange,
  extractAddressFields,
  extractPaymentMethodFields,
  extractPreferencesFields,
  sanitizePaymentMethod,
} = require("../controllers/user");

test("extractProfileFields validates name, email, and avatar URL", () => {
  const ok = extractProfileFields({
    name: "  Asha Rao ",
    email: "  Asha@Example.COM ",
    avatar: "https://example.com/a.png",
  });
  assert.equal(ok.error, undefined);
  assert.deepEqual(ok.fields, {
    name: "Asha Rao",
    email: "asha@example.com",
    avatar: "https://example.com/a.png",
  });

  assert.ok(extractProfileFields({}).error);
  assert.ok(extractProfileFields({ email: "not-an-email" }).error);
  assert.ok(extractProfileFields({ avatar: "javascript:alert(1)" }).error);
});

test("validatePasswordChange enforces currentPassword, min length, and difference", () => {
  assert.equal(
    validatePasswordChange({ currentPassword: "oldpass", newPassword: "newpassword" }).error,
    undefined
  );
  assert.ok(validatePasswordChange({ currentPassword: "", newPassword: "newpassword" }).error);
  assert.ok(validatePasswordChange({ currentPassword: "oldpass", newPassword: "short" }).error);
  assert.ok(validatePasswordChange({ currentPassword: "samepass", newPassword: "samepass" }).error);
});

test("extractAddressFields validates required line1 on create and partial updates", () => {
  const created = extractAddressFields({
    label: " Home ",
    line1: " 42 Library Lane ",
    city: "Bengaluru",
    isDefault: true,
  });
  assert.equal(created.error, undefined);
  assert.deepEqual(created.fields, {
    label: "Home",
    line1: "42 Library Lane",
    city: "Bengaluru",
    isDefault: true,
  });

  assert.ok(extractAddressFields({ city: "Pune" }).error);
  assert.ok(extractAddressFields({ line1: "  " }, { partial: true }).error);
  assert.deepEqual(
    extractAddressFields({ isDefault: true }, { partial: true }).fields,
    { isDefault: true }
  );
});

test("extractPaymentMethodFields rejects raw card numbers and validates card/upi tokens", () => {
  assert.ok(
    extractPaymentMethodFields({ type: "card", cardNumber: "4111111111111111", last4: "1111" }).error
  );
  assert.ok(extractPaymentMethodFields({ type: "card", cvv: "123", last4: "1111" }).error);
  assert.ok(extractPaymentMethodFields({ type: "card", last4: "12" }).error);
  assert.ok(extractPaymentMethodFields({ type: "upi", vpa: "invalid-vpa" }).error);

  const card = extractPaymentMethodFields({
    type: "Card",
    label: "HDFC Visa",
    last4: "4242",
    token: "tok_abc123",
    isDefault: true,
  });
  assert.equal(card.error, undefined);
  assert.deepEqual(card.fields, {
    type: "card",
    label: "HDFC Visa",
    last4: "4242",
    token: "tok_abc123",
    isDefault: true,
  });

  const upi = extractPaymentMethodFields({ type: "UPI", label: "Personal", vpa: "Asha@OKHDFC" });
  assert.equal(upi.error, undefined);
  assert.deepEqual(upi.fields, { type: "upi", label: "Personal", vpa: "asha@okhdfc" });

  // sanitizePaymentMethod must never leak token
  const safe = sanitizePaymentMethod({ _id: "1", ...card.fields });
  assert.equal("token" in safe, false);
  assert.equal(safe.last4, "4242");
});

test("extractPreferencesFields validates theme enum and newsletter boolean", () => {
  assert.deepEqual(extractPreferencesFields({ theme: "Dark", newsletter: true }).fields, {
    theme: "dark",
    newsletter: true,
  });
  assert.ok(extractPreferencesFields({}).error);
  assert.ok(extractPreferencesFields({ theme: "sepia" }).error);
  assert.ok(extractPreferencesFields({ newsletter: "yes" }).error);
});
