const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeOrderStatus,
  parseCheckoutPayload,
  formatOrder,
  formatOrderSummary,
  countBooksBought,
} = require("../controllers/order");

test("normalizeOrderStatus accepts new enum values and maps legacy labels", () => {
  assert.equal(normalizeOrderStatus("placed"), "placed");
  assert.equal(normalizeOrderStatus("Out-For-Delivery"), "out-for-delivery");
  assert.equal(normalizeOrderStatus("Order Placed"), "placed");
  assert.equal(normalizeOrderStatus("Out for delivery"), "out-for-delivery");
  assert.equal(normalizeOrderStatus("Delivered"), "delivered");
  assert.equal(normalizeOrderStatus("Canceled"), "cancelled");
  assert.equal(normalizeOrderStatus("unknown"), null);
});

test("parseCheckoutPayload validates shippingAddress and payment and applies user fallback", () => {
  const fallback = parseCheckoutPayload(
    {},
    { fallbackName: "Jane", fallbackAddress: "221B Baker St" }
  );
  assert.equal(fallback.error, undefined);
  assert.deepEqual(fallback.shippingAddress, { name: "Jane", line1: "221B Baker St" });
  assert.deepEqual(fallback.payment, { method: "cod", status: "pending" });

  const full = parseCheckoutPayload({
    shippingAddress: { name: "  Asha ", line1: "14 MG Road", city: "Bengaluru", pincode: "560001" },
    payment: { method: "UPI", ref: "txn_123" },
  });
  assert.equal(full.error, undefined);
  assert.deepEqual(full.shippingAddress, {
    name: "Asha",
    line1: "14 MG Road",
    city: "Bengaluru",
    pincode: "560001",
  });
  assert.deepEqual(full.payment, { method: "upi", status: "pending", ref: "txn_123" });

  assert.ok(parseCheckoutPayload({ shippingAddress: { city: "Pune" } }).error);
  assert.ok(parseCheckoutPayload({ payment: { method: "crypto" } }).error);
});

test("formatOrder and formatOrderSummary normalize both multi-book and legacy single-book orders", () => {
  const legacy = formatOrderSummary({
    _id: "6766d4a42905a337db407214",
    book: { _id: "b1", title: "Dracula", author: "Bram Stoker", price: 299 },
    status: "Out for delivery",
    createdAt: "2026-01-01T00:00:00Z",
  });
  assert.equal(legacy.number, "BB-07214");
  assert.equal(legacy.status, "out-for-delivery");
  assert.equal(legacy.total, 299);
  assert.equal(legacy.items.length, 1);
  assert.equal(legacy.items[0].title, "Dracula");

  const modern = formatOrder({
    _id: "6766d4a42905a337db407215",
    number: "BB-20417",
    items: [
      { book: "b1", title: "Dracula", author: "Bram Stoker", format: "paperback", qty: 1, unitPrice: 299 },
      { book: "b2", title: "Jane Eyre", author: "Charlotte Brontë", format: "hardcover", qty: 2, unitPrice: 450 },
    ],
    subtotal: 1199,
    discount: 120,
    promoCode: "AUTUMN10",
    shipping: 0,
    giftWrap: 49,
    total: 1128,
    status: "shipped",
    statusHistory: [{ status: "placed", at: "2026-01-02T00:00:00Z" }],
  });
  assert.equal(modern.number, "BB-20417");
  assert.equal(modern.items.length, 2);
  assert.equal(modern.total, 1128);
  assert.equal(modern.promoCode, "AUTUMN10");
  assert.equal(modern.status, "shipped");
});

test("countBooksBought sums item quantities across non-cancelled multi-book and legacy orders", () => {
  assert.equal(
    countBooksBought([
      { status: "placed", items: [{ qty: 2 }, { qty: 1 }] },
      { status: "Delivered", book: "b1" },
      { status: "cancelled", items: [{ qty: 5 }] },
      { status: "Canceled", book: "b2" },
    ]),
    4
  );
});
