const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const {
  normalizeList,
  migrateLegacyFavouritesArray,
  formatFavouritesResponse,
} = require("../controllers/favourite");

test("normalizeList validates allowed favourite lists", () => {
  assert.equal(normalizeList("saved"), "saved");
  assert.equal(normalizeList(" Want-To-Read "), "want-to-read");
  assert.equal(normalizeList("archived"), null);
  assert.equal(normalizeList(null), null);
});

test("migrateLegacyFavouritesArray converts plain IDs, preserves subdocs, and deduplicates", () => {
  const b1 = new mongoose.Types.ObjectId();
  const b2 = new mongoose.Types.ObjectId();
  const fallback = new Date("2026-01-15T00:00:00Z");

  // Already migrated -> no-op
  const clean = [{ book: b1, savedAt: fallback, list: "want-to-read", stockAtSave: 0 }];
  assert.equal(migrateLegacyFavouritesArray(clean, fallback).changed, false);

  // Mixed legacy IDs + subdoc + duplicates + invalid entry
  const res = migrateLegacyFavouritesArray(
    [b1, String(b1), { book: b2, savedAt: new Date("2026-02-01T00:00:00Z"), list: "want-to-read", stockAtSave: 0 }, "not-an-id"],
    fallback
  );
  assert.equal(res.changed, true);
  assert.equal(res.normalized.length, 2);
  assert.equal(String(res.normalized[0].book), String(b1));
  assert.equal(res.normalized[0].list, "saved");
  assert.equal(res.normalized[0].savedAt.getTime(), fallback.getTime());
  assert.equal(res.normalized[0].stockAtSave, undefined);
  assert.equal(String(res.normalized[1].book), String(b2));
  assert.equal(res.normalized[1].list, "want-to-read");
  assert.equal(res.normalized[1].stockAtSave, 0);
});

test("formatFavouritesResponse computes onSale, backInStock, counts, and skips orphaned books", () => {
  const res = formatFavouritesResponse([
    {
      book: { _id: "1", title: "Sale & Restocked", price: 300, mrp: 450, stock: 5 },
      savedAt: "2026-01-10T00:00:00Z",
      list: "want-to-read",
      stockAtSave: 0,
    },
    {
      book: null, // orphaned reference
      savedAt: "2026-01-11T00:00:00Z",
      list: "saved",
    },
    {
      book: { _id: "2", title: "Regular", price: 400, mrp: 400, stock: 8 },
      savedAt: "2026-01-12T00:00:00Z",
      list: "saved",
      stockAtSave: 4,
    },
    {
      book: { _id: "3", title: "Still Out", price: 250, stock: 0 },
      savedAt: "2026-01-13T00:00:00Z",
      list: "saved",
      stockAtSave: 0,
    },
  ]);

  assert.equal(res.backInStockCount, 1);
  assert.equal(res.data.length, 3);
  // Newest-first (reverse order)
  assert.equal(res.data[0].book._id, "3");
  assert.equal(res.data[0].onSale, false);
  assert.equal(res.data[0].backInStock, false);

  assert.equal(res.data[1].book._id, "2");
  assert.equal(res.data[1].onSale, false);
  assert.equal(res.data[1].backInStock, false);

  assert.equal(res.data[2].book._id, "1");
  assert.equal(res.data[2].list, "want-to-read");
  assert.equal(res.data[2].onSale, true);
  assert.equal(res.data[2].backInStock, true);
});
