const test = require("node:test");
const assert = require("node:assert/strict");
const {
  extractPickFields,
  extractListFields,
  assembleLanding,
} = require("../controllers/curation");

const BOOK_ID = "6766d4a42905a337db407214";

test("extractPickFields validates create and partial updates", () => {
  const created = extractPickFields({
    type: "staff-pick",
    book: BOOK_ID,
    staff: { name: " Ananya ", desk: "Fiction desk " },
    quote: "Wild, cruel and impossible to put down.",
    position: 1,
    activeFrom: "2026-10-01T00:00:00Z",
    activeTo: "2026-12-31T00:00:00Z",
  });

  assert.equal(created.error, undefined);
  assert.equal(created.fields.type, "staff-pick");
  assert.deepEqual(created.fields.staff, { name: "Ananya", desk: "Fiction desk" });
  assert.equal(created.fields.position, 1);

  assert.ok(extractPickFields({ type: "unknown", book: BOOK_ID }).error);
  assert.ok(extractPickFields({ type: "editors-pick", book: "bad-id" }).error);
  assert.ok(
    extractPickFields({
      type: "editors-pick",
      book: BOOK_ID,
      activeFrom: "2026-12-31",
      activeTo: "2026-10-01",
    }).error
  );
  assert.ok(extractPickFields({ type: "editors-pick", book: BOOK_ID, position: "" }).error);

  const cleared = extractPickFields({ activeTo: null }, { partial: true });
  assert.equal(cleared.error, undefined);
  assert.deepEqual(cleared.unset, { activeTo: 1 });
  const partialStaff = extractPickFields({ staff: { desk: "Poetry desk" } }, { partial: true });
  assert.deepEqual(partialStaff.fields, { "staff.desk": "Poetry desk" });
  assert.ok(extractPickFields({}, { partial: true }).error);
});

test("extractListFields validates dated list inputs", () => {
  const created = extractListFields({ title: " Autumn list ", number: 14 });
  assert.equal(created.error, undefined);
  assert.deepEqual(created.fields, { title: "Autumn list", number: 14 });

  assert.ok(extractListFields({ title: "Autumn list", number: 0 }).error);
  assert.ok(extractListFields({ title: "", number: 1 }).error);
  assert.ok(extractListFields({}, { partial: true }).error);
});

test("assembleLanding skips orphaned books and formats landing payload", () => {
  const b1 = { _id: "1", title: "Middlemarch" };
  const b2 = { _id: "2", title: "Frankenstein" };
  const b3 = { _id: "3", title: "Persuasion" };
  const b4 = { _id: "4", title: "Wuthering Heights" };

  const data = assembleLanding(
    { _id: "l1", title: "Autumn list", number: 14 },
    [{ book: null }, { book: b1 }, { book: b2 }, { book: b3 }],
    [{ _id: "p4", book: b4, staff: { name: "Ananya", desk: "Fiction desk" }, quote: "Great." }]
  );

  assert.deepEqual(data.list, { _id: "l1", title: "Autumn list", number: 14 });
  assert.deepEqual(data.editorsPick, { featured: b1, flanking: [b2, b3] });
  assert.equal(data.staffPick.book, b4);
  assert.equal(data.staffPick.shortQuote, "Great.");

  const empty = assembleLanding(null, [], []);
  assert.deepEqual(empty, { list: null, editorsPick: null, staffPick: null });
});
