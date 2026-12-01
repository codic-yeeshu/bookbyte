const test = require("node:test");
const assert = require("node:assert/strict");
const { extractReviewFields, formatReview } = require("../controllers/review");

test("extractReviewFields validates rating range, quote length, and partial updates", () => {
  const created = extractReviewFields({ rating: 5, quote: "  Loved every page.  " });
  assert.equal(created.error, undefined);
  assert.deepEqual(created.fields, { rating: 5, quote: "Loved every page." });

  assert.equal(extractReviewFields({ rating: 4 }).error, undefined);
  assert.ok(extractReviewFields({}).error);
  assert.ok(extractReviewFields({ rating: 0 }).error);
  assert.ok(extractReviewFields({ rating: 6 }).error);
  assert.ok(extractReviewFields({ rating: 4.5 }).error);
  assert.ok(extractReviewFields({ rating: "" }).error);
  assert.ok(extractReviewFields({ rating: null }).error);
  assert.ok(extractReviewFields({ rating: true }).error);
  assert.ok(extractReviewFields({ rating: 5, quote: "x".repeat(501) }).error);
  assert.ok(extractReviewFields({ rating: 5, quote: 123 }).error);

  const updated = extractReviewFields({ quote: "Updated thought" }, { partial: true });
  assert.deepEqual(updated.fields, { quote: "Updated thought" });
  assert.ok(extractReviewFields({}, { partial: true }).error);
});

test("formatReview maps populated user and handles missing user gracefully", () => {
  const withUser = formatReview({
    _id: "r1",
    rating: 5,
    quote: "Great read",
    user: { _id: "u1", username: "meera" },
    verifiedBuyer: true,
    createdAt: "2026-10-01T00:00:00Z",
  });
  assert.deepEqual(withUser, {
    _id: "r1",
    rating: 5,
    quote: "Great read",
    author: "meera",
    userId: "u1",
    verifiedBuyer: true,
    createdAt: "2026-10-01T00:00:00Z",
  });

  const orphan = formatReview({ _id: "r2", rating: 3, user: null, createdAt: "2026-10-01T00:00:00Z" });
  assert.equal(orphan.author, "Reader");
  assert.equal(orphan.quote, "");
  assert.equal(orphan.verifiedBuyer, false);
});
