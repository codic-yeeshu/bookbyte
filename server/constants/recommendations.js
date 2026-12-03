const DEFAULT_ALSO_SHELVED_LIMIT = 6;
const MAX_ALSO_SHELVED_LIMIT = 24;
const DEFAULT_FOR_YOU_LIMIT = 6;
const MAX_FOR_YOU_LIMIT = 24;
const COOCCURRENCE_USER_CAP = 500;
const TOP_AUTHORS_LIMIT = 12;

const FINDER_FORMATS = new Set(["print", "ebook", "either"]);
const TASTE_FORMAT_LIST = ["print", "ebook", "either", ""];
const TASTE_LENGTH_LIST = ["weekend", "weeks", "long", ""];

const FINDER_LENGTHS = {
  weekend: { reason: "a weekend", test: (p) => p < 300 },
  weeks: { reason: "a few weeks", test: (p) => p >= 300 && p <= 600 },
  long: { reason: "a long read", test: (p) => p > 600 },
};

module.exports = {
  DEFAULT_ALSO_SHELVED_LIMIT,
  MAX_ALSO_SHELVED_LIMIT,
  DEFAULT_FOR_YOU_LIMIT,
  MAX_FOR_YOU_LIMIT,
  COOCCURRENCE_USER_CAP,
  TOP_AUTHORS_LIMIT,
  FINDER_FORMATS,
  TASTE_FORMAT_LIST,
  TASTE_LENGTH_LIST,
  FINDER_LENGTHS,
};
