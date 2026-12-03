const test = require("node:test");
const assert = require("node:assert/strict");
const {
  startOfIsoWeek,
  tallyOrderUnits,
  rankWithMovement,
} = require("../controllers/bestsellers");
const { extractBookFields } = require("../controllers/book");

test("startOfIsoWeek normalizes any day in the week to UTC Monday 00:00", () => {
  // 2026-12-03 is Thursday -> Monday is 2026-11-30
  assert.equal(
    startOfIsoWeek(new Date("2026-12-03T15:30:00Z")).toISOString(),
    "2026-11-30T00:00:00.000Z"
  );
  // 2026-12-06 is Sunday -> Monday is still 2026-11-30
  assert.equal(
    startOfIsoWeek(new Date("2026-12-06T23:59:59Z")).toISOString(),
    "2026-11-30T00:00:00.000Z"
  );
  // 2026-11-30 is Monday
  assert.equal(
    startOfIsoWeek(new Date("2026-11-30T08:00:00Z")).toISOString(),
    "2026-11-30T00:00:00.000Z"
  );
});

test("tallyOrderUnits sums quantities across multi-book and legacy orders descending", () => {
  const b1 = "6766d4a42905a337db407211";
  const b2 = "6766d4a42905a337db407212";
  const b3 = "6766d4a42905a337db407213";

  const tallied = tallyOrderUnits([
    { items: [{ book: b1, qty: 2 }, { book: b2, qty: 5 }] },
    { items: [{ book: b1, qty: 4 }, { book: "invalid", qty: 10 }] },
    { book: b3 },
    { book: b1 },
  ]);

  assert.deepEqual(tallied, [
    { bookId: b1, units: 7 },
    { bookId: b2, units: 5 },
    { bookId: b3, units: 1 },
  ]);
});

test("rankWithMovement computes 1-based ranks and previousRank movement", () => {
  const b1 = "6766d4a42905a337db407211";
  const b2 = "6766d4a42905a337db407212";
  const b3 = "6766d4a42905a337db407213";

  const ranked = rankWithMovement(
    [
      { bookId: b1, units: 10 },
      { bookId: b2, units: 8 },
      { bookId: b3, units: 5 },
    ],
    [
      { book: b2, rank: 1 },
      { book: b3, rank: 3 },
    ],
    2
  );

  assert.deepEqual(ranked, [
    { bookId: b1, rank: 1, units: 10, previousRank: null },
    { bookId: b2, rank: 2, units: 8, previousRank: 1 },
  ]);
});

test("extractBookFields validates optional releaseDate", () => {
  const base = {
    url: "https://example.com/cover.jpg",
    title: "Upcoming Novel",
    author: "Author Name",
    price: 399,
    desc: "Description",
    language: "English",
  };
  const ok = extractBookFields({ ...base, releaseDate: "2027-03-15" });
  assert.equal(ok.error, undefined);
  assert.ok(ok.fields.releaseDate instanceof Date);
  assert.equal(ok.fields.releaseDate.toISOString(), "2027-03-15T00:00:00.000Z");

  assert.equal(extractBookFields({ ...base, releaseDate: "not-a-date" }).error, "Invalid releaseDate");
});
