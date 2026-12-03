const test = require("node:test");
const assert = require("node:assert/strict");
const {
  computeReadMinutes,
  extractPostFields,
  resolveAuthorName,
  formatPostSummary,
  formatPostDetail,
} = require("../controllers/journal");

const B1 = "6766d4a42905a337db407211";
const B2 = "6766d4a42905a337db407212";
const U1 = "6766d4a42905a337db407299";

test("computeReadMinutes computes reading time from markdown body", () => {
  assert.equal(computeReadMinutes(""), 1);
  assert.equal(computeReadMinutes("Short note."), 1);
  assert.equal(computeReadMinutes(Array(401).fill("word").join(" ")), 3);
  assert.equal(
    computeReadMinutes("## Heading\n\nRead [this essay](https://example.com/a/b/c) now."),
    1
  );
});

test("extractPostFields validates create and partial payloads", () => {
  const ok = extractPostFields({
    title: "In defence of re-reading",
    kind: "essay",
    dek: "The second time through is where a book starts talking back.",
    body: Array(450).fill("chapter").join(" "),
    heroImageUrl: "https://example.com/hero.jpg",
    author: { name: "Ananya Rao", user: U1 },
    books: [B1, B2, B1],
    featured: true,
    status: "published",
    publishedAt: "2026-10-21",
  });
  assert.equal(ok.error, undefined);
  assert.equal(ok.fields.slug, "in-defence-of-re-reading");
  assert.equal(ok.fields.readMinutes, 3);
  assert.deepEqual(ok.fields.books, [B1, B2]);
  assert.deepEqual(ok.fields.author, { name: "Ananya Rao", user: U1 });
  assert.equal(ok.fields.status, "published");
  assert.equal(ok.fields.featured, true);

  assert.ok(extractPostFields({}).error);
  assert.ok(extractPostFields({ title: "No kind" }).error);
  assert.ok(extractPostFields({ title: "Bad kind", kind: "podcast" }).error);
  assert.ok(
    extractPostFields({ title: "Bad url", kind: "essay", heroImageUrl: "javascript:alert(1)" }).error
  );
  assert.ok(extractPostFields({ title: "Bad book", kind: "essay", books: ["not-an-id"] }).error);
  assert.ok(extractPostFields({ title: "Bad status", kind: "essay", status: "archived" }).error);
  assert.ok(extractPostFields({}, { partial: true }).error);

  const partial = extractPostFields({ status: "published", featured: false }, { partial: true });
  assert.equal(partial.error, undefined);
  assert.equal(partial.fields.status, "published");
  assert.equal(partial.fields.featured, false);
  assert.equal(partial.fields.readMinutes, undefined);
});

test("formatPostSummary and formatPostDetail resolve author and filter populated books", () => {
  const post = {
    _id: "p1",
    slug: "gothic-for-beginners",
    title: "Gothic for beginners",
    kind: "reading-list",
    dek: "Start here if you want to be scared.",
    body: "Paragraph one.\n\nParagraph two.",
    readMinutes: 5,
    heroImageUrl: "https://example.com/gothic.jpg",
    author: { user: { username: "ananya", name: "Ananya Rao" } },
    books: [{ _id: B1, title: "Frankenstein" }, null],
    featured: true,
    publishedAt: "2026-09-08T00:00:00Z",
  };

  const summary = formatPostSummary(post);
  assert.equal(summary.author, "Ananya Rao");
  assert.equal("body" in summary, false);
  assert.equal("books" in summary, false);

  const detail = formatPostDetail(post);
  assert.equal(detail.body, "Paragraph one.\n\nParagraph two.");
  assert.equal(detail.books.length, 1);
  assert.equal(detail.books[0].title, "Frankenstein");

  assert.equal(resolveAuthorName({}), "The Bookbyte team");
  assert.equal(resolveAuthorName({ author: { name: "Kabir Shah" } }), "Kabir Shah");
});
