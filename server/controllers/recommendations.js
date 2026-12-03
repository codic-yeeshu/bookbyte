const mongoose = require("mongoose");
const Book = require("../models/book");
const User = require("../models/user");
const Order = require("../models/order");
const Genre = require("../models/genre");
const { parsePositiveInt } = require("../utils/parse");
const { toSlug } = require("../utils/slug");
const {
  DEFAULT_ALSO_SHELVED_LIMIT,
  MAX_ALSO_SHELVED_LIMIT,
  DEFAULT_FOR_YOU_LIMIT,
  MAX_FOR_YOU_LIMIT,
  COOCCURRENCE_USER_CAP,
  TOP_AUTHORS_LIMIT,
  FINDER_FORMATS,
  FINDER_LENGTHS,
} = require("../constants/recommendations");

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
    const seen = new Set();
    for (const g of body.genres) {
      const cleaned = toSlug(g);
      if (cleaned && !seen.has(cleaned)) {
        seen.add(cleaned);
        genres.push(cleaned);
      }
    }
  }

  const authors = [];
  if (body.authors !== undefined) {
    if (!Array.isArray(body.authors) || !body.authors.every((a) => typeof a === "string")) {
      return { error: "authors must be an array of strings" };
    }
    const seen = new Set();
    for (const a of body.authors) {
      const cleaned = a.trim();
      const key = cleaned.toLowerCase();
      if (cleaned && !seen.has(key)) {
        seen.add(key);
        authors.push(cleaned);
      }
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
  { genres = [], authors = [], format = "", length = null },
  { genreNames = new Map(), cooccurringIds = new Set(), includeCooccurring = false } = {}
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
    const isCooccurring = cooccurringIds.has(String(book._id));

    let similarAuthor = null;
    if (!exactAuthor && authorSet.size) {
      const sharedGenre = bookGenres.find((g) => selectedAuthorGenres.has(g));
      if (sharedGenre) {
        similarAuthor = selectedAuthorGenres.get(sharedGenre);
      } else if (isCooccurring) {
        similarAuthor = authors[0];
      }
    }

    const cooccurringOnly = includeCooccurring && isCooccurring;
    if (hasPreference && !matchedGenre && !exactAuthor && !similarAuthor && !cooccurringOnly) {
      continue;
    }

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
    } else if (cooccurringOnly) {
      reasons.push("Readers with your shelf");
      score += 2;
    }
    if (isCooccurring && !cooccurringOnly && includeCooccurring) {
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
  const oids = seedBookIds
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  if (!oids.length) return [];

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

const extractUserSignals = (user = {}, orders = []) => {
  const seedSet = new Set();
  const addId = (id) => {
    if (id && mongoose.Types.ObjectId.isValid(id)) seedSet.add(String(id));
  };

  for (const fav of user.favourites || []) addId(fav?.book ?? fav);
  for (const line of user.cart || []) addId(line?.book ?? line);
  for (const order of orders) {
    if (order.status === "cancelled" || order.status === "Canceled") continue;
    if (Array.isArray(order.items) && order.items.length) {
      for (const item of order.items) addId(item?.book);
    } else {
      addId(order.book);
    }
  }

  const genres = Array.isArray(user.favouriteGenres) ? user.favouriteGenres : [];
  const authors = Array.isArray(user.favouriteAuthors) ? user.favouriteAuthors : [];
  const format = user.tastePreferences?.format || "";
  const length = user.tastePreferences?.length || null;

  const hasActivity = seedSet.size > 0;
  const hasExplicitPreferences =
    genres.length > 0 || authors.length > 0 || Boolean(format) || Boolean(length);

  return {
    seedIds: [...seedSet],
    preferences: { genres, authors, format, length },
    hasActivity,
    hasExplicitPreferences,
    needsPreferences: !hasActivity && !hasExplicitPreferences,
  };
};

const mergeSignalsWithSeedBooks = (seedBooks = [], preferences = {}) => {
  const genreCounts = new Map();
  const authorCounts = new Map();

  for (const book of seedBooks) {
    for (const g of book.genres || []) {
      genreCounts.set(g, (genreCounts.get(g) || 0) + 1);
    }
    if (book.author) {
      authorCounts.set(book.author, (authorCounts.get(book.author) || 0) + 1);
    }
  }

  const derivedGenres = [...genreCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([g]) => g);
  const derivedAuthors = [...authorCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([a]) => a);

  const genres = [...new Set([...(preferences.genres || []), ...derivedGenres])];
  const seenAuthors = new Set();
  const authors = [];
  for (const a of [...(preferences.authors || []), ...derivedAuthors]) {
    const key = a.toLowerCase();
    if (!seenAuthors.has(key)) {
      seenAuthors.add(key);
      authors.push(a);
    }
  }

  return {
    genres,
    authors,
    format: preferences.format || "",
    length: preferences.length || null,
  };
};

const topAuthorsFromBooks = (books = []) => {
  const counts = new Map();
  for (const b of books) {
    if (b.author) counts.set(b.author, (counts.get(b.author) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, TOP_AUTHORS_LIMIT)
    .map(([author]) => author);
};

const loadAuthorAndGenreOptions = async () => {
  const [genreDocs, authorRows] = await Promise.all([
    Genre.find().select("slug name count").sort({ name: 1 }).lean(),
    Book.aggregate([
      { $match: { author: { $nin: [null, ""] } } },
      { $group: { _id: "$author", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: TOP_AUTHORS_LIMIT },
    ]),
  ]);

  return {
    availableGenres: genreDocs,
    availableAuthors: authorRows.map((r) => r._id),
  };
};

const computeForYouList = async (user, orders, limit) => {
  const signals = extractUserSignals(user, orders);
  if (signals.needsPreferences) {
    const options = await loadAuthorAndGenreOptions();
    return {
      needsPreferences: true,
      source: "empty",
      preferences: signals.preferences,
      data: [],
      ...options,
    };
  }

  const [books, genreDocs, seedBooks] = await Promise.all([
    Book.find().lean(),
    Genre.find().select("slug name").lean(),
    signals.seedIds.length
      ? Book.find({ _id: { $in: signals.seedIds } }).select("genres author").lean()
      : Promise.resolve([]),
  ]);

  const genreNames = new Map(genreDocs.map((g) => [g.slug, g.name]));
  const combinedPrefs = mergeSignalsWithSeedBooks(seedBooks, signals.preferences);

  const cooccurrenceSeeds = [...signals.seedIds];
  if (!cooccurrenceSeeds.length && combinedPrefs.authors.length) {
    const authorSet = new Set(combinedPrefs.authors.map((a) => a.toLowerCase()));
    for (const b of books) {
      if (authorSet.has((b.author || "").toLowerCase())) {
        cooccurrenceSeeds.push(String(b._id));
      }
    }
  }

  const cooccurringIds = cooccurrenceSeeds.length
    ? new Set(await findCooccurringBookIds(cooccurrenceSeeds))
    : new Set();

  const excludeSet = new Set(signals.seedIds);
  const candidateBooks = books.filter((b) => !excludeSet.has(String(b._id)));

  const scored = scoreFinderBooks(candidateBooks, combinedPrefs, {
    genreNames,
    cooccurringIds,
    includeCooccurring: true,
  });

  return {
    needsPreferences: false,
    source: signals.hasActivity ? "activity" : "preferences",
    preferences: signals.preferences,
    availableAuthors: topAuthorsFromBooks(books),
    data: scored.slice(0, limit),
  };
};

const getForYou = async (req, res) => {
  try {
    const parsedLimit = parsePositiveInt(req.query.limit, DEFAULT_FOR_YOU_LIMIT);
    if (parsedLimit.invalid) {
      return res.status(400).json({ message: "Invalid limit" });
    }
    const limit = Math.min(parsedLimit.value, MAX_FOR_YOU_LIMIT);

    const [user, orders] = await Promise.all([
      User.findById(req.user.id)
        .select("favourites cart favouriteGenres favouriteAuthors tastePreferences")
        .lean(),
      Order.find({ user: req.user.id }).select("items.book book status").lean(),
    ]);

    if (!user) return res.status(404).json({ message: "User not found" });

    const result = await computeForYouList(user, orders, limit);
    return res.status(200).json({ status: "Success", ...result });
  } catch (err) {
    console.error("Error in recommendations controller, getForYou:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updateForYouPreferences = async (req, res) => {
  try {
    const parsedLimit = parsePositiveInt(req.query.limit, DEFAULT_FOR_YOU_LIMIT);
    if (parsedLimit.invalid) {
      return res.status(400).json({ message: "Invalid limit" });
    }
    const limit = Math.min(parsedLimit.value, MAX_FOR_YOU_LIMIT);

    const parsed = parseFinderPayload(req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    if (!parsed.genres.length && !parsed.authors.length && !parsed.format && !parsed.length) {
      return res.status(400).json({
        message: "Pick at least one genre, author, format, or length to build your shelf.",
      });
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      {
        $set: {
          favouriteGenres: parsed.genres,
          favouriteAuthors: parsed.authors,
          tastePreferences: {
            format: parsed.format || "",
            length: parsed.length || "",
          },
        },
      },
      { new: true }
    )
      .select("favourites cart favouriteGenres favouriteAuthors tastePreferences")
      .lean();

    if (!updatedUser) return res.status(404).json({ message: "User not found" });

    const orders = await Order.find({ user: req.user.id }).select("items.book book status").lean();
    const result = await computeForYouList(updatedUser, orders, limit);

    return res.status(200).json({ status: "Success", ...result });
  } catch (err) {
    console.error("Error in recommendations controller, updateForYouPreferences:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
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
  getForYou,
  updateForYouPreferences,
  rankCooccurringIds,
  parseFinderPayload,
  scoreFinderBooks,
  extractUserSignals,
  mergeSignalsWithSeedBooks,
};
