const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const {
  STARTER_GENRES,
  hasLegacyCartEntries,
  collectAuthorNamesBySlug,
} = require("../scripts/backfill");

test("hasLegacyCartEntries detects plain ObjectId/string carts and ignores line subdocs", () => {
  const oid = new mongoose.Types.ObjectId();
  assert.equal(hasLegacyCartEntries([]), false);
  assert.equal(hasLegacyCartEntries([{ book: oid, format: "paperback", qty: 1 }]), false);
  assert.equal(hasLegacyCartEntries([oid]), true);
  assert.equal(hasLegacyCartEntries([String(oid)]), true);
  assert.equal(
    hasLegacyCartEntries([{ book: oid, format: "paperback", qty: 1 }, oid]),
    true
  );
});

test("collectAuthorNamesBySlug deduplicates authors by normalized slug", () => {
  const map = collectAuthorNamesBySlug([
    { author: "Charlotte Brontë" },
    { author: "  Charlotte Bronte " },
    { author: "Jane Austen" },
    { author: "" },
  ]);
  assert.equal(map.size, 2);
  assert.equal(map.get("charlotte-bronte"), "Charlotte Brontë");
  assert.equal(map.get("jane-austen"), "Jane Austen");
  assert.equal(STARTER_GENRES.length, 8);
});
