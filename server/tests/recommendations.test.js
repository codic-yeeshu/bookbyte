const test = require("node:test");
const assert = require("node:assert/strict");
const {
  rankCooccurringIds,
  parseFinderPayload,
  scoreFinderBooks,
  extractUserSignals,
  mergeSignalsWithSeedBooks,
} = require("../controllers/recommendations");

test("rankCooccurringIds tallies favourites, cart lines, and orders while excluding seeds", () => {
  const b1 = "6766d4a42905a337db407211";
  const b2 = "6766d4a42905a337db407212";
  const b3 = "6766d4a42905a337db407213";
  const b4 = "6766d4a42905a337db407214";
  const ranked = rankCooccurringIds(
    [
      { favourites: [{ book: b1 }, { book: b2 }, { book: b3 }, "bad-id"], cart: [{ book: b2 }] },
      { favourites: [b1, { book: b3 }], cart: [{ book: b4 }] },
    ],
    [{ items: [{ book: b2 }, { book: b1 }] }, { book: b1 }],
    [b1]
  );
  assert.deepEqual(ranked, [b2, b3, b4]);
});

test("parseFinderPayload validates and normalizes finder answers", () => {
  const ok = parseFinderPayload({
    genres: [" Classics ", "Fantasy"],
    authors: [" George Eliot "],
    format: "Print",
    length: "weeks",
  });
  assert.equal(ok.error, undefined);
  assert.deepEqual(ok, {
    genres: ["classics", "fantasy"],
    authors: ["George Eliot"],
    format: "print",
    length: "weeks",
  });

  assert.equal(parseFinderPayload({ length: null, format: "" }).error, undefined);
  assert.ok(parseFinderPayload({ genres: "classics" }).error);
  assert.ok(parseFinderPayload({ authors: [123] }).error);
  assert.ok(parseFinderPayload({ format: "vinyl" }).error);
  assert.ok(parseFinderPayload({ length: "forever" }).error);
});

test("scoreFinderBooks ranks by satisfied answers and includes 'writers like them'", () => {
  const books = [
    { _id: "1", title: "Middlemarch", author: "George Eliot", genres: ["classics"], format: "hardcover", pages: 800, ratingAverage: 4.5 },
    { _id: "2", title: "Jane Eyre", author: "Charlotte Brontë", genres: ["classics"], format: "paperback", pages: 500, ratingAverage: 4.7 },
    { _id: "3", title: "Dune", author: "Frank Herbert", genres: ["science"], format: "ebook", pages: 550, ratingAverage: 4.8 },
    { _id: "4", title: "Short Story", author: "George Eliot", genres: ["classics"], format: "paperback", pages: 420, ratingAverage: 4.2 },
  ];

  const genreNames = new Map([["classics", "Classics"]]);
  const res = scoreFinderBooks(
    books,
    { genres: ["classics"], authors: ["George Eliot"], format: "print", length: "weeks" },
    { genreNames }
  );

  // "Short Story" matches genre + exact author + weeks (score 5); "Jane Eyre" matches genre + similar author + weeks (score 4);
  // "Middlemarch" fails length (800 > 600); "Dune" fails format (ebook) and genre/author.
  assert.deepEqual(
    res.map((r) => r.book._id),
    ["4", "2"]
  );
  assert.deepEqual(res[0].reasons, ["Classics", "George Eliot", "a few weeks"]);
  assert.deepEqual(res[1].reasons, ["Classics", "like George Eliot", "a few weeks"]);
});

test("scoreFinderBooks includes co-occurring shelf matches when includeCooccurring=true", () => {
  const books = [
    { _id: "1", title: "Middlemarch", author: "George Eliot", genres: ["classics"], ratingAverage: 4.5 },
    { _id: "2", title: "Invisible Cities", author: "Italo Calvino", genres: ["magical-realism"], ratingAverage: 4.8 },
  ];
  const res = scoreFinderBooks(
    books,
    { genres: ["classics"], authors: [] },
    { cooccurringIds: new Set(["2"]), includeCooccurring: true }
  );
  assert.deepEqual(res.map((r) => r.book._id), ["2", "1"]);
  assert.deepEqual(res[0].reasons, ["Readers with your shelf"]);
});

test("extractUserSignals detects empty shelf vs activity vs saved preferences", () => {
  const empty = extractUserSignals({}, []);
  assert.equal(empty.needsPreferences, true);
  assert.equal(empty.hasActivity, false);

  const prefsOnly = extractUserSignals(
    { favouriteGenres: ["fiction"], favouriteAuthors: ["Ananya"] },
    []
  );
  assert.equal(prefsOnly.needsPreferences, false);
  assert.equal(prefsOnly.hasActivity, false);
  assert.equal(prefsOnly.hasExplicitPreferences, true);

  const withActivity = extractUserSignals(
    { favourites: [{ book: "6766d4a42905a337db407211" }] },
    [{ status: "cancelled", items: [{ book: "6766d4a42905a337db407299" }] }]
  );
  assert.equal(withActivity.needsPreferences, false);
  assert.equal(withActivity.hasActivity, true);
  assert.deepEqual(withActivity.seedIds, ["6766d4a42905a337db407211"]);
});

test("mergeSignalsWithSeedBooks combines saved preferences and activity-derived genres/authors", () => {
  const merged = mergeSignalsWithSeedBooks(
    [
      { genres: ["classics", "poetry"], author: "George Eliot" },
      { genres: ["classics"], author: "George Eliot" },
    ],
    { genres: ["sci-fi"], authors: ["Ursula K. Le Guin"], format: "print", length: "weeks" }
  );
  assert.deepEqual(merged.genres, ["sci-fi", "classics", "poetry"]);
  assert.deepEqual(merged.authors, ["Ursula K. Le Guin", "George Eliot"]);
  assert.equal(merged.format, "print");
  assert.equal(merged.length, "weeks");
});
