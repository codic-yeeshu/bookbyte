const path = require("path");
const mongoose = require("mongoose");
const Book = require("../models/book");
const Author = require("../models/author");
const Genre = require("../models/genre");
const Pick = require("../models/pick");
const CurationList = require("../models/curationList");
const Review = require("../models/review");
const User = require("../models/user");
const Order = require("../models/order");
const { normalizeLegacyCart } = require("../controllers/cart");
const { toSlug } = require("../utils/slug");

const STARTER_GENRES = [
  { name: "Literary Fiction", slug: "literary-fiction", order: 1 },
  { name: "Classics", slug: "classics", order: 2 },
  { name: "Mystery & Crime", slug: "mystery-crime", order: 3 },
  { name: "Fantasy", slug: "fantasy", order: 4 },
  { name: "History", slug: "history", order: 5 },
  { name: "Poetry", slug: "poetry", order: 6 },
  { name: "Philosophy", slug: "philosophy", order: 7 },
  { name: "Science", slug: "science", order: 8 },
];

const DEFAULT_BOOK_STOCK = 10;
const DEFAULT_BOOK_FORMAT = "paperback";

const hasLegacyCartEntries = (cart) =>
  Array.isArray(cart) &&
  cart.some(
    (item) =>
      !item ||
      typeof item !== "object" ||
      item instanceof mongoose.Types.ObjectId ||
      !item.book
  );

const collectAuthorNamesBySlug = (books) => {
  const bySlug = new Map();
  for (const b of books) {
    if (typeof b.author !== "string" || !b.author.trim()) continue;
    const name = b.author.trim();
    const slug = toSlug(name);
    if (slug && !bySlug.has(slug)) bySlug.set(slug, name);
  }
  return bySlug;
};

async function backfillGenres(dryRun) {
  const existing = await Genre.find({
    $or: [
      { slug: { $in: STARTER_GENRES.map((g) => g.slug) } },
      { name: { $in: STARTER_GENRES.map((g) => g.name) } },
    ],
  })
    .select("slug name")
    .lean();
  const existingSlugs = new Set(existing.map((g) => g.slug));
  const existingNames = new Set(existing.map((g) => g.name));
  const missing = STARTER_GENRES.filter(
    (g) => !existingSlugs.has(g.slug) && !existingNames.has(g.name)
  );

  if (!dryRun && missing.length) {
    await Genre.bulkWrite(
      missing.map((g) => ({
        updateOne: {
          filter: { slug: g.slug },
          update: { $setOnInsert: g },
          upsert: true,
        },
      }))
    );
  }

  return { genresToInsert: missing.length };
}

async function backfillAuthors(dryRun) {
  const books = await Book.find().select("_id author authorRef").lean();
  const namesBySlug = collectAuthorNamesBySlug(books);
  const slugs = [...namesBySlug.keys()];

  const existingAuthors = slugs.length
    ? await Author.find({ slug: { $in: slugs } }).select("_id slug").lean()
    : [];
  const authorIdBySlug = new Map(existingAuthors.map((a) => [a.slug, a._id]));

  const missingSlugs = slugs.filter((s) => !authorIdBySlug.has(s));

  if (!dryRun && missingSlugs.length) {
    await Author.bulkWrite(
      missingSlugs.map((slug) => ({
        updateOne: {
          filter: { slug },
          update: { $setOnInsert: { name: namesBySlug.get(slug), slug, bio: "" } },
          upsert: true,
        },
      }))
    );
    const created = await Author.find({ slug: { $in: missingSlugs } })
      .select("_id slug")
      .lean();
    for (const a of created) authorIdBySlug.set(a.slug, a._id);
  }

  const unlinkedBooks = books.filter((b) => {
    if (b.authorRef || typeof b.author !== "string") return false;
    const slug = toSlug(b.author);
    return Boolean(slug) && (dryRun ? namesBySlug.has(slug) : authorIdBySlug.has(slug));
  });

  if (!dryRun && unlinkedBooks.length) {
    await Book.bulkWrite(
      unlinkedBooks.map((b) => ({
        updateOne: {
          filter: { _id: b._id, $or: [{ authorRef: { $exists: false } }, { authorRef: null }] },
          update: { $set: { authorRef: authorIdBySlug.get(toSlug(b.author)) } },
        },
      }))
    );
  }

  return {
    authorsToCreate: missingSlugs.length,
    booksToLinkAuthorRef: unlinkedBooks.length,
  };
}

async function backfillBookDefaults(dryRun) {
  const missingFormatFilter = { $or: [{ format: { $exists: false } }, { format: null }] };
  const missingStockFilter = { $or: [{ stock: { $exists: false } }, { stock: null }] };
  const missingRatingFilter = {
    $or: [
      { ratingAverage: { $exists: false } },
      { ratingAverage: null },
      { ratingCount: { $exists: false } },
      { ratingCount: null },
    ],
  };

  const [missingFormat, missingStock, missingRating] = await Promise.all([
    Book.countDocuments(missingFormatFilter),
    Book.countDocuments(missingStockFilter),
    Book.countDocuments(missingRatingFilter),
  ]);

  if (!dryRun) {
    if (missingFormat) {
      await Book.updateMany(missingFormatFilter, { $set: { format: DEFAULT_BOOK_FORMAT } });
    }
    if (missingStock) {
      await Book.updateMany(missingStockFilter, { $set: { stock: DEFAULT_BOOK_STOCK } });
    }
    if (missingRating) {
      await Book.updateMany(
        { $or: [{ ratingAverage: { $exists: false } }, { ratingAverage: null }] },
        { $set: { ratingAverage: 0 } }
      );
      await Book.updateMany(
        { $or: [{ ratingCount: { $exists: false } }, { ratingCount: null }] },
        { $set: { ratingCount: 0 } }
      );
    }

    // Recompute ratings from any existing Review documents.
    const reviewStats = await Review.aggregate([
      { $group: { _id: "$book", count: { $sum: 1 }, avg: { $avg: "$rating" } } },
    ]);
    if (reviewStats.length) {
      await Book.bulkWrite(
        reviewStats.map((s) => ({
          updateOne: {
            filter: { _id: s._id },
            update: {
              $set: {
                ratingCount: s.count,
                ratingAverage: Math.round(s.avg * 10) / 10,
              },
            },
          },
        }))
      );
    }
  }

  return {
    booksMissingFormat: missingFormat,
    booksMissingStock: missingStock,
    booksMissingRating: missingRating,
  };
}

async function backfillLegacyCarts(dryRun) {
  const cursor = User.collection.find({ cart: { $exists: true, $ne: [] } }, { projection: { cart: 1 } });
  let legacyUsers = 0;

  for await (const doc of cursor) {
    if (!hasLegacyCartEntries(doc.cart)) continue;
    legacyUsers++;
    if (!dryRun) {
      await normalizeLegacyCart(doc._id);
    }
  }

  return { legacyCartUsers: legacyUsers };
}

async function ensureIndexes(dryRun) {
  if (dryRun) return { indexesEnsured: false };
  const models = [Book, Author, Genre, Pick, CurationList, Review, User, Order];
  await Promise.all(models.map((m) => m.createIndexes()));
  return { indexesEnsured: true, modelCount: models.length };
}

async function main() {
  require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });
  const dryRun = process.argv.includes("--dry-run");
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error("Missing MONGO_URI in server/.env");
    process.exit(1);
  }

  await mongoose.connect(uri);
  try {
    const mode = dryRun ? "DRY RUN (no changes written)" : "LIVE BACKFILL";
    console.log(`Running BookByte MongoDB backfill — ${mode}`);

    const summary = {
      genres: await backfillGenres(dryRun),
      authors: await backfillAuthors(dryRun),
      books: await backfillBookDefaults(dryRun),
      carts: await backfillLegacyCarts(dryRun),
      indexes: await ensureIndexes(dryRun),
    };

    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Backfill failed:", err);
    process.exit(1);
  });
}

module.exports = {
  STARTER_GENRES,
  hasLegacyCartEntries,
  collectAuthorNamesBySlug,
};
