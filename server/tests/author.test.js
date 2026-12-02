const test = require("node:test");
const assert = require("node:assert/strict");
const { toSlug } = require("../utils/slug");
const { extractAuthorFields } = require("../controllers/author");

test("toSlug strips diacritics and normalizes author names", () => {
  assert.equal(toSlug("Charlotte Brontë"), "charlotte-bronte");
  assert.equal(toSlug("F. Scott Fitzgerald"), "f-scott-fitzgerald");
});

test("extractAuthorFields validates create and partial updates", () => {
  const created = extractAuthorFields({
    name: "  Charlotte Brontë ",
    bio: "English novelist and poet.",
    born: 1816,
    died: "1855",
    portraitUrl: "https://example.com/bronte.jpg",
  });
  assert.equal(created.error, undefined);
  assert.deepEqual(created.fields, {
    name: "Charlotte Brontë",
    slug: "charlotte-bronte",
    bio: "English novelist and poet.",
    born: "1816",
    died: "1855",
    portraitUrl: "https://example.com/bronte.jpg",
  });

  assert.ok(extractAuthorFields({}).error);
  assert.ok(extractAuthorFields({ name: "!!!" }).error);
  assert.ok(extractAuthorFields({ name: "Jane Austen", born: {} }).error);

  const cleared = extractAuthorFields({ died: null, portraitUrl: "" }, { partial: true });
  assert.equal(cleared.error, undefined);
  assert.deepEqual(cleared.unset, { died: 1, portraitUrl: 1 });
  assert.ok(extractAuthorFields({}, { partial: true }).error);
});
