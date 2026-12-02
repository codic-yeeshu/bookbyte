const test = require("node:test");
const assert = require("node:assert/strict");
const {
  defaultFormatForBook,
  resolveLinePrice,
  formatCartResponse,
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
