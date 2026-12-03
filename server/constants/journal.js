const POST_KIND_LIST = ["essay", "interview", "reading-list", "shop-notes"];
const POST_KINDS = new Set(POST_KIND_LIST);

const POST_STATUS_LIST = ["draft", "published"];
const POST_STATUSES = new Set(POST_STATUS_LIST);

const DEFAULT_PAGE_LIMIT = 12;
const MAX_PAGE_LIMIT = 50;
const WORDS_PER_MINUTE = 200;

const HTTP_URL_RE = /^https?:\/\/\S+$/i;

module.exports = {
  POST_KIND_LIST,
  POST_KINDS,
  POST_STATUS_LIST,
  POST_STATUSES,
  DEFAULT_PAGE_LIMIT,
  MAX_PAGE_LIMIT,
  WORDS_PER_MINUTE,
  HTTP_URL_RE,
};
