const test = require("node:test");
const assert = require("node:assert/strict");
const { buildBookQuery, extractBookFields } = require("../controllers/book");

test("buildBookQuery uses defaults when query is empty", () => {
  const res = buildBookQuery({});
  assert.deepEqual(res.filter, {});
  assert.deepEqual(res.sort, { createdAt: -1 });
  assert.equal(res.page, 1);
  assert.equal(res.limit, 24);
});

test("buildBookQuery parses search, filters, repeatable genres, sort, and pagination", () => {
  const res = buildBookQuery({
    q: "Brontë",
    genre: ["Classics", "poetry, literary-fiction"],
    format: "print",
    language: "English",
    minPrice: "100",
    maxPrice: "500",
    minRating: "4",
    inStock: "true",
    sort: "relevance",
    page: "2",
    limit: "12",
  });

  assert.equal(res.error, undefined);
  assert.deepEqual(res.filter.$text, { $search: "Brontë" });
  assert.deepEqual(res.filter.genres, { $in: ["classics", "poetry", "literary-fiction"] });
  assert.equal(res.filter.$or.length, 2);
  assert.deepEqual(res.filter.price, { $gte: 100, $lte: 500 });
  assert.deepEqual(res.filter.ratingAverage, { $gte: 4 });
  assert.deepEqual(res.filter.stock, { $gt: 0 });
  assert.deepEqual(res.projection, { score: { $meta: "textScore" } });
  assert.deepEqual(res.sort, { score: { $meta: "textScore" }, createdAt: -1 });
  assert.equal(res.page, 2);
  assert.equal(res.limit, 12);
});

test("buildBookQuery rejects invalid params and clamps limit", () => {
  assert.ok(buildBookQuery({ format: "vinyl" }).error);
  assert.ok(buildBookQuery({ sort: "popular" }).error);
  assert.ok(buildBookQuery({ minPrice: "500", maxPrice: "100" }).error);
  assert.ok(buildBookQuery({ minRating: "6" }).error);
  assert.ok(buildBookQuery({ page: "0" }).error);
  assert.equal(buildBookQuery({ limit: "999" }).limit, 100);
});

test("extractBookFields validates optional catalog fields and ignores rating fields", () => {
  const base = {
    url: "https://example.com/a.jpg",
    title: "Jane Eyre",
    subtitle: "An Autobiography",
    author: "Charlotte Brontë",
    price: 299,
    mrp: 399,
    desc: "Classic novel",
    language: "English",
    genres: ["Classics", " Literary-Fiction "],
    format: "Hardcover",
    editions: [{ format: "Hardcover", price: 299, note: "Cloth" }],
    pages: 532,
    stock: 5,
    publisher: "Penguin",
    publishedYear: 1847,
    editionYear: 2022,
    isbn: "",
    isbn13: "978-0-14-144114-6",
    dimensions: "13 × 20 cm",
    tags: ["Victorian"],
    ratingAverage: 5,
    ratingCount: 999,
  };

  const { fields, error } = extractBookFields(base);
  assert.equal(error, undefined);
  assert.deepEqual(fields.genres, ["classics", "literary-fiction"]);
  assert.equal(fields.format, "hardcover");
  assert.equal(fields.isbn, undefined);
  assert.equal(fields.isbn13, "978-0-14-144114-6");
  assert.equal(fields.ratingAverage, undefined);
  assert.equal(fields.ratingCount, undefined);

  assert.ok(extractBookFields({ ...base, format: "scroll" }).error);
  assert.ok(extractBookFields({ ...base, pages: 0 }).error);
  assert.ok(extractBookFields({ ...base, stock: -1 }).error);
});
