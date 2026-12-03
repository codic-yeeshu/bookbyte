const test = require("node:test");
const assert = require("node:assert/strict");
const {
  extractCollectionFields,
  resolveCuratorName,
  isFeaturedNow,
  formatCollectionsResponse,
} = require("../controllers/collection");

const B1 = "6766d4a42905a337db407211";
const B2 = "6766d4a42905a337db407212";
const U1 = "6766d4a42905a337db407299";

test("extractCollectionFields validates create and partial payloads", () => {
  const ok = extractCollectionFields({
    title: "The Gothic Winter",
    description: "Long nights and crumbling houses",
    curator: { name: "Ananya", user: U1 },
    books: [B1, B2, B1],
    featuredFrom: "2026-12-01",
    featuredTo: "2026-12-31",
    position: 1,
    published: true,
  });
  assert.equal(ok.error, undefined);
  assert.equal(ok.fields.slug, "the-gothic-winter");
  assert.deepEqual(ok.fields.books, [B1, B2]);
  assert.deepEqual(ok.fields.curator, { name: "Ananya", user: U1 });

  assert.ok(extractCollectionFields({}).error);
  assert.ok(extractCollectionFields({ title: "X", books: ["bad-id"] }).error);
  assert.ok(
    extractCollectionFields({
      title: "X",
      featuredFrom: "2026-12-31",
      featuredTo: "2026-12-01",
    }).error
  );
  assert.equal(extractCollectionFields({ published: false }, { partial: true }).error, undefined);
});

test("isFeaturedNow checks featured window boundaries", () => {
  const now = new Date("2026-12-15T00:00:00Z");
  assert.equal(isFeaturedNow({}, now), false);
  assert.equal(
    isFeaturedNow({ featuredFrom: "2026-12-01", featuredTo: "2026-12-31" }, now),
    true
  );
  assert.equal(
    isFeaturedNow({ featuredFrom: "2027-01-01", featuredTo: "2027-01-31" }, now),
    false
  );
});

test("formatCollectionsResponse selects active featured collection and formats covers & spines", () => {
  const now = new Date("2026-12-15T00:00:00Z");
  const books = Array.from({ length: 6 }, (_, i) => ({
    _id: `b${i + 1}`,
    title: `Book ${i + 1}`,
  }));

  const res = formatCollectionsResponse(
    [
      {
        _id: "c1",
        slug: "the-gothic-winter",
        title: "The Gothic Winter",
        blurb: "For long nights.",
        curator: { name: "Ananya" },
        books,
        featuredFrom: "2026-12-01",
        featuredTo: "2026-12-31",
      },
      {
        _id: "c2",
        slug: "sea-stories",
        title: "Sea Stories",
        description: "Whales and voyages",
        curator: { user: { username: "arjun", name: "Arjun" } },
        books: [...books, null],
        position: 2,
      },
    ],
    now
  );

  assert.equal(res.featured.slug, "the-gothic-winter");
  assert.equal(res.featured.count, 6);
  assert.equal(res.featured.covers.length, 4);
  assert.equal(res.featured.curator, "Ananya");

  assert.equal(res.data.length, 1);
  assert.equal(res.data[0].slug, "sea-stories");
  assert.equal(res.data[0].count, 6);
  assert.equal(res.data[0].spineBooks.length, 5);
  assert.equal(res.data[0].curator, "Arjun");
  assert.equal(resolveCuratorName({}), "Bookbyte Staff");
});
