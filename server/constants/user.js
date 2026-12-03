const THEMES = new Set(["light", "dark", "system"]);
const PAYMENT_TYPES = new Set(["upi", "card"]);
const FORBIDDEN_CARD_FIELDS = ["cardNumber", "number", "pan", "cvv", "cvc", "expiry"];
const ADDRESS_STRING_FIELDS = ["label", "name", "line1", "line2", "city", "state", "pincode", "phone"];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VPA_RE = /^[^\s@]+@[^\s@]+$/;
const LAST4_RE = /^\d{4}$/;
const HTTP_URL_RE = /^https?:\/\/\S+$/i;

module.exports = {
  THEMES,
  PAYMENT_TYPES,
  FORBIDDEN_CARD_FIELDS,
  ADDRESS_STRING_FIELDS,
  EMAIL_RE,
  VPA_RE,
  LAST4_RE,
  HTTP_URL_RE,
};
