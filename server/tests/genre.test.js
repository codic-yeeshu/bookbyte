const test = require("node:test");
const assert = require("node:assert/strict");
const { toSlug, extractGenreFields, mergeGenreCounts } = require("../controllers/genre");

test("toSlug normalizes names into URL-safe slugs", () => {
  assert.equal(toSlug("Mystery & Crime"), "mystery-crime");
  assert.equal(toSlug("  Literary Fiction  "), "literary-fiction");
  assert.equal(toSlug("Sci-Fi / 2026"), "sci-fi-2026");
});

test("extractGenreFields validates create and partial update payloads", () => {
  const created = extractGenreFields({ name: "Mystery & Crime", order: 3 });
  assert.equal(created.error, undefined);
  assert.deepEqual(created.fields, {
    name: "Mystery & Crime",
    slug: "mystery-crime",
    order: 3,
  });

  const explicitSlug = extractGenreFields({ name: "Sci-Fi", slug: "Science Fiction" });
  assert.equal(explicitSlug.fields.slug, "science-fiction");

  assert.ok(extractGenreFields({}).error);
  assert.ok(extractGenreFields({ name: "!!!" }).error);
  assert.ok(extractGenreFields({ name: "Poetry", order: "abc" }).error);
  assert.ok(extractGenreFields({ name: "Poetry", order: "" }).error);
  assert.ok(extractGenreFields({ name: "Poetry", order: null }).error);
  assert.ok(extractGenreFields({ name: "Poetry", order: true }).error);

  const updated = extractGenreFields({ order: 5 }, { partial: true });
  assert.deepEqual(updated.fields, { order: 5 });
  assert.ok(extractGenreFields({}, { partial: true }).error);
});

test("mergeGenreCounts attaches book counts and defaults missing slugs to 0", () => {
  const result = mergeGenreCounts(
    [
      { _id: "1", name: "Classics", slug: "classics", order: 1 },
      { _id: "2", name: "Poetry", slug: "poetry", order: 2 },
    ],
    [{ _id: "classics", count: 14 }]
  );

  assert.deepEqual(result, [
    { _id: "1", name: "Classics", slug: "classics", order: 1, count: 14 },
    { _id: "2", name: "Poetry", slug: "poetry", order: 2, count: 0 },
  ]);
});
