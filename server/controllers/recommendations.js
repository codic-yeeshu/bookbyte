const mongoose = require("mongoose");
const Book = require("../models/book");
const User = require("../models/user");
const Order = require("../models/order");
const Genre = require("../models/genre");
const { parsePositiveInt } = require("../utils/parse");

const DEFAULT_ALSO_SHELVED_LIMIT = 6;
const MAX_ALSO_SHELVED_LIMIT = 24;
const COOCCURRENCE_USER_CAP = 500;

const FINDER_FORMATS = new Set(["print", "ebook", "either"]);
const FINDER_LENGTHS = {
  weekend: { reason: "a weekend", test: (p) => p < 300 },
  weeks: { reason: "a few weeks", test: (p) => p >= 300 && p <= 600 },
  long: { reason: "a long read", test: (p) => p > 600 },
};

const titleCaseSlug = (slug) =>
  slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const isEbook = (book) => {
  if (typeof book.format === "string" && book.format.trim()) {
    return book.format.trim().toLowerCase() === "ebook";
  }
  const editions = book.editions || [];
  return editions.length > 0 && editions.every((e) => e?.format?.toLowerCase() === "ebook");
};

const hasEbook = (book) => {
  if (typeof book.format === "string" && book.format.trim().toLowerCase() === "ebook") {
    return true;
  }
  return (book.editions || []).some((e) => e?.format?.toLowerCase() === "ebook");
};

const matchesFinderFormat = (book, format) => {
  if (!format || format === "either") return true;
  if (format === "ebook") return hasEbook(book);
  return !isEbook(book);
};

const rankCooccurringIds = (users, orders, excludeIds) => {
  const excluded = new Set(excludeIds.map(String));
  const scores = new Map();
  const bump = (id) => {
    if (!id || !mongoose.Types.ObjectId.isValid(id)) return;
    const key = String(id);
    if (excluded.has(key)) return;
    scores.set(key, (scores.get(key) || 0) + 1);
  };

  for (const u of users) {
    for (const fav of u.favourites || []) bump(fav?.book ?? fav);
    for (const line of u.cart || []) bump(line?.book ?? line);
  }
  for (const o of orders) {
    if (Array.isArray(o.items) && o.items.length) {
      for (const item of o.items) bump(item?.book);
    } else {
      bump(o.book);
    }
  }

  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
};

const parseFinderPayload = (body = {}) => {
  const genres = [];
  if (body.genres !== undefined) {
    if (!Array.isArray(body.genres) || !body.genres.every((g) => typeof g === "string")) {
      return { error: "genres must be an array of strings" };
    }
    for (const g of body.genres) {
      const cleaned = g.trim().toLowerCase();
      if (cleaned) genres.push(cleaned);
    }
  }

  const authors = [];
  if (body.authors !== undefined) {
    if (!Array.isArray(body.authors) || !body.authors.every((a) => typeof a === "string")) {
      return { error: "authors must be an array of strings" };
    }
    for (const a of body.authors) {
      const cleaned = a.trim();
      if (cleaned) authors.push(cleaned);
    }
  }

  let format = "";
  if (body.format !== undefined && body.format !== null && body.format !== "") {
    if (typeof body.format !== "string") return { error: "Invalid format" };
    format = body.format.trim().toLowerCase();
    if (!FINDER_FORMATS.has(format)) return { error: "Invalid format" };
  }

  let length = null;
  if (body.length !== undefined && body.length !== null && body.length !== "") {
    if (typeof body.length !== "string" || !FINDER_LENGTHS[body.length.trim().toLowerCase()]) {
      return { error: "Invalid length" };
    }
    length = body.length.trim().toLowerCase();
  }

  return { genres, authors, format, length };
};

const scoreFinderBooks = (
  books,
  { genres, authors, format, length },
  { genreNames = new Map(), cooccurringIds = new Set() } = {}
) => {
  const authorSet = new Set(authors.map((a) => a.toLowerCase()));
  const selectedAuthorGenres = new Map();
  if (authorSet.size) {
    for (const b of books) {
      if (authorSet.has((b.author || "").toLowerCase())) {
        for (const g of b.genres || []) {
          if (!selectedAuthorGenres.has(g)) selectedAuthorGenres.set(g, b.author);
        }
      }
    }
  }

  const span = length ? FINDER_LENGTHS[length] : null;
  const hasPreference = genres.length > 0 || authors.length > 0;
  const matches = [];

  for (const book of books) {
    if (!matchesFinderFormat(book, format)) continue;
    if (span && (book.pages == null || !span.test(book.pages))) continue;

    const bookGenres = book.genres || [];
    const matchedGenre = bookGenres.find((g) => genres.includes(g));
    const exactAuthor = authorSet.has((book.author || "").toLowerCase());

    let similarAuthor = null;
    if (!exactAuthor && authorSet.size) {
      const sharedGenre = bookGenres.find((g) => selectedAuthorGenres.has(g));
      if (sharedGenre) {
        similarAuthor = selectedAuthorGenres.get(sharedGenre);
      } else if (cooccurringIds.has(String(book._id))) {
        similarAuthor = authors[0];
      }
    }

    if (hasPreference && !matchedGenre && !exactAuthor && !similarAuthor) continue;

    const reasons = [];
    let score = 0;
    if (matchedGenre) {
      reasons.push(genreNames.get(matchedGenre) || titleCaseSlug(matchedGenre));
      score += 2;
    }
    if (exactAuthor) {
      reasons.push(book.author);
      score += 2;
    } else if (similarAuthor) {
      reasons.push(`like ${similarAuthor}`);
      score += 1;
    }
    if (span) {
      reasons.push(span.reason);
      score += 1;
    }

    matches.push({ book, reasons, score });
  }

  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const ratingDiff = (b.book.ratingAverage || 0) - (a.book.ratingAverage || 0);
    if (ratingDiff !== 0) return ratingDiff;
    return new Date(b.book.createdAt || 0) - new Date(a.book.createdAt || 0);
  });

  return matches.map(({ book, reasons }) => ({ book, reasons }));
};

// shortcut: caps co-occurrence user sample at 500, upgrade to a precomputed table if user volume grows large
const findCooccurringBookIds = async (seedBookIds) => {
  const oids = seedBookIds.map((id) => new mongoose.Types.ObjectId(id));
  const [users, orderUserIds] = await Promise.all([
    User.find({
      $or: [
        { "favourites.book": { $in: oids } },
        { favourites: { $in: oids } },
        { "cart.book": { $in: oids } },
      ],
    })
      .select("favourites cart.book")
      .limit(COOCCURRENCE_USER_CAP)
      .lean(),
    Order.find({ $or: [{ "items.book": { $in: oids } }, { book: { $in: oids } }] }).distinct("user"),
  ]);

  const cappedOrderUsers = orderUserIds.slice(0, COOCCURRENCE_USER_CAP);
  const coOrders = cappedOrderUsers.length
    ? await Order.find({ user: { $in: cappedOrderUsers } })
        .select("items.book book")
        .lean()
    : [];

  return rankCooccurringIds(users, coOrders, seedBookIds);
};

const getAlsoShelved = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid book ID" });
    }

    const parsedLimit = parsePositiveInt(req.query.limit, DEFAULT_ALSO_SHELVED_LIMIT);
    if (parsedLimit.invalid) {
      return res.status(400).json({ message: "Invalid limit" });
    }
    const limit = Math.min(parsedLimit.value, MAX_ALSO_SHELVED_LIMIT);

    const target = await Book.findById(id).select("genres author").lean();
    if (!target) {
      return res.status(404).json({ message: "Book not found" });
    }

    const rankedIds = (await findCooccurringBookIds([id])).slice(0, limit);
    const chosen = [];
    const seen = new Set([String(id)]);

    if (rankedIds.length) {
      const docs = await Book.find({ _id: { $in: rankedIds } }).lean();
      const byId = new Map(docs.map((d) => [String(d._id), d]));
      for (const bid of rankedIds) {
        const doc = byId.get(bid);
        if (doc && !seen.has(bid)) {
          chosen.push(doc);
          seen.add(bid);
        }
      }
    }

    if (chosen.length < limit && target.genres?.length) {
      const sameGenre = await Book.find({
        _id: { $nin: [...seen] },
        genres: { $in: target.genres },
      })
        .sort({ ratingAverage: -1, ratingCount: -1, createdAt: -1 })
        .limit(limit - chosen.length)
        .lean();
      for (const doc of sameGenre) {
        chosen.push(doc);
        seen.add(String(doc._id));
      }
    }

    if (chosen.length < limit) {
      const fallback = await Book.find({ _id: { $nin: [...seen] } })
        .sort({ ratingAverage: -1, ratingCount: -1, createdAt: -1 })
        .limit(limit - chosen.length)
        .lean();
      chosen.push(...fallback);
    }

    return res.status(200).json({ status: "Success", data: chosen });
  } catch (err) {
    console.error("Error in recommendations controller, getAlsoShelved:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const finder = async (req, res) => {
  try {
    const parsed = parseFinderPayload(req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    const [books, genreDocs] = await Promise.all([
      Book.find().lean(),
      Genre.find().select("slug name").lean(),
    ]);
    const genreNames = new Map(genreDocs.map((g) => [g.slug, g.name]));

    let cooccurringIds = new Set();
    if (parsed.authors.length) {
      const authorSet = new Set(parsed.authors.map((a) => a.toLowerCase()));
      const seedIds = books
        .filter((b) => authorSet.has((b.author || "").toLowerCase()))
        .map((b) => String(b._id));
      if (seedIds.length) {
        cooccurringIds = new Set(await findCooccurringBookIds(seedIds));
      }
    }

    const data = scoreFinderBooks(books, parsed, { genreNames, cooccurringIds });
    return res.status(200).json({
      status: "Success",
      data,
      total: data.length,
    });
  } catch (err) {
    console.error("Error in recommendations controller, finder:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  getAlsoShelved,
  finder,
  rankCooccurringIds,
  parseFinderPayload,
  scoreFinderBooks,
};
