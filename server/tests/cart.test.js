const test = require("node:test");
const assert = require("node:assert/strict");
const {
  defaultFormatForBook,
  resolveLinePrice,
  formatCartResponse,
  evaluatePromo,
  computeCartSummary,
  parseAddPayload,
  parseUpdateLinePayload,
} = require("../controllers/cart");

const BOOK_ID = "6766d4a42905a337db407214";

test("defaultFormatForBook prefers valid book format, then first edition, then paperback", () => {
  assert.equal(defaultFormatForBook({ format: "hardcover" }), "hardcover");
  assert.equal(
    defaultFormatForBook({ format: "audiobook", editions: [{ format: "eBook", price: 99 }] }),
    "ebook"
  );
  assert.equal(defaultFormatForBook({}), "paperback");
});

test("resolveLinePrice matches edition price case-insensitively and falls back to book price", () => {
  const book = {
    price: 349,
    editions: [
      { format: "Hardcover", price: 499 },
      { format: "eBook", price: 149 },
    ],
  };
  assert.equal(resolveLinePrice(book, "hardcover"), 499);
  assert.equal(resolveLinePrice(book, "ebook"), 149);
  assert.equal(resolveLinePrice(book, "paperback"), 349);
});

test("formatCartResponse computes subtotal over selected lines only and skips missing books", () => {
  const bookA = { _id: "b1", title: "Book A", price: 200, editions: [{ format: "Hardcover", price: 300 }] };
  const bookB = { _id: "b2", title: "Book B", price: 150 };

  const res = formatCartResponse([
    { _id: "l1", book: bookA, format: "hardcover", qty: 2, selected: true },
    { _id: "l2", book: bookB, format: "paperback", qty: 3, selected: false },
    { _id: "l3", book: null, format: "paperback", qty: 1, selected: true },
  ]);

  assert.equal(res.data.length, 2);
  assert.equal(res.data[0]._id, "l2");
  assert.equal(res.data[1]._id, "l1");
  assert.equal(res.data[1].unitPrice, 300);
  assert.equal(res.data[1].lineTotal, 600);
  assert.equal(res.subtotal, 600);
});

test("parseAddPayload and parseUpdateLinePayload validate inputs at trust boundaries", () => {
  const okAdd = parseAddPayload({ bookId: BOOK_ID, format: "Hardcover", qty: 3 });
  assert.equal(okAdd.error, undefined);
  assert.deepEqual(okAdd, { bookId: BOOK_ID, format: "hardcover", qty: 3 });

  assert.ok(parseAddPayload({ bookId: "bad" }).error);
  assert.ok(parseAddPayload({ bookId: BOOK_ID, format: "vinyl" }).error);
  assert.ok(parseAddPayload({ bookId: BOOK_ID, qty: 0 }).error);
  assert.ok(parseAddPayload({ bookId: BOOK_ID, qty: 100 }).error);

  assert.deepEqual(parseUpdateLinePayload({ qty: 2, selected: false }).patch, {
    qty: 2,
    selected: false,
  });
  assert.ok(parseUpdateLinePayload({}).error);
  assert.ok(parseUpdateLinePayload({ selected: "true" }).error);
  assert.ok(parseUpdateLinePayload({ qty: 0 }).error);
  assert.ok(parseUpdateLinePayload({ format: "audio" }).error);
});

test("evaluatePromo validates windows, limits, minSubtotal, and computes percent/flat caps", () => {
  const now = new Date("2026-06-15T00:00:00Z");

  assert.equal(evaluatePromo(null, 500, { now }).error, "That code isn't valid");
  assert.deepEqual(
    evaluatePromo({ code: "AUTUMN10", type: "percent", value: 10 }, 857, { now }),
    { code: "AUTUMN10", discount: 86 }
  );
  assert.deepEqual(
    evaluatePromo({ code: "CAP50", type: "percent", value: 50, maxDiscount: 100 }, 500, { now }),
    { code: "CAP50", discount: 100 }
  );
  assert.deepEqual(
    evaluatePromo({ code: "FLAT200", type: "flat", value: 200 }, 150, { now }),
    { code: "FLAT200", discount: 150 }
  );
  assert.equal(
    evaluatePromo({ code: "MIN500", type: "flat", value: 50, minSubtotal: 500 }, 400, { now }).error,
    "Minimum order ₹500"
  );
  assert.equal(
    evaluatePromo(
      { code: "EXPIRED", type: "percent", value: 10, activeTo: "2026-06-01T00:00:00Z" },
      500,
      { now }
    ).error,
    "That code isn't valid"
  );
  assert.equal(
    evaluatePromo(
      { code: "FUTURE", type: "percent", value: 10, activeFrom: "2026-07-01T00:00:00Z" },
      500,
      { now }
    ).error,
    "That code isn't valid"
  );
  assert.equal(
    evaluatePromo(
      { code: "MAXED", type: "flat", value: 50, usageLimit: 5, usedCount: 5 },
      500,
      { now }
    ).error,
    "That code isn't valid"
  );
  assert.equal(
    evaluatePromo(
      { code: "ONCE", type: "flat", value: 50, perUserLimit: 1 },
      500,
      { now, userUsageCount: 1 }
    ).error,
    "That code isn't valid"
  );
});

test("computeCartSummary calculates selected-only subtotal, shipping threshold, gift wrap, and promo", () => {
  const lines = [
    { qty: 2, lineTotal: 600, selected: true },
    { qty: 1, lineTotal: 257, selected: true },
    { qty: 3, lineTotal: 900, selected: false },
  ];

  // Subtotal 857 (>= 499 free shipping), AUTUMN10 (-86), no gift wrap => 771
  assert.deepEqual(
    computeCartSummary(lines, {
      promo: { code: "AUTUMN10", type: "percent", value: 10 },
      giftWrap: false,
    }),
    {
      subtotal: 857,
      count: 3,
      discount: 86,
      promoCode: "AUTUMN10",
      shipping: 0,
      giftWrap: 0,
      total: 771,
    }
  );

  // Subtotal 300 (< 499 => ₹49 shipping), gift wrap (+₹49), promo below minSubtotal ignored
  assert.deepEqual(
    computeCartSummary([{ qty: 1, lineTotal: 300, selected: true }], {
      promo: { code: "MIN500", type: "flat", value: 50, minSubtotal: 500 },
      giftWrap: true,
    }),
    {
      subtotal: 300,
      count: 1,
      discount: 0,
      promoCode: null,
      shipping: 49,
      giftWrap: 49,
      total: 398,
    }
  );

  // Nothing selected => everything 0
  assert.deepEqual(
    computeCartSummary([{ qty: 1, lineTotal: 300, selected: false }], {
      promo: { code: "AUTUMN10", type: "percent", value: 10 },
      giftWrap: true,
    }),
    {
      subtotal: 0,
      count: 0,
      discount: 0,
      promoCode: null,
      shipping: 0,
      giftWrap: 0,
      total: 0,
    }
  );
});
