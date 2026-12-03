const mongoose = require("mongoose");
const Book = require("../models/book");
const Order = require("../models/order");
const BestsellerSnapshot = require("../models/bestsellerSnapshot");
const { parsePositiveInt } = require("../utils/parse");

const PERIOD_DAYS = { week: 7, month: 30 };
const DEFAULT_BESTSELLER_LIMIT = 6;
const MAX_BESTSELLER_LIMIT = 24;
const DEFAULT_COMING_SOON_LIMIT = 12;
const MAX_COMING_SOON_LIMIT = 50;
const MS_PER_DAY = 86_400_000;

const startOfIsoWeek = (date = new Date()) => {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - day);
  return d;
};

const tallyOrderUnits = (orders = []) => {
  const counts = new Map();
  const add = (bookId, qty) => {
    if (!bookId || !mongoose.Types.ObjectId.isValid(bookId)) return;
    const key = String(bookId);
    const n = Number.isFinite(qty) && qty > 0 ? qty : 1;
    counts.set(key, (counts.get(key) || 0) + n);
  };

  for (const order of orders) {
    if (Array.isArray(order.items) && order.items.length) {
      for (const item of order.items) {
        add(item?.book, item?.qty);
      }
    } else if (order.book) {
      add(order.book, 1);
    }
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([bookId, units]) => ({ bookId, units }));
};

const rankWithMovement = (rankedEntries = [], previousEntries = [], limit = DEFAULT_BESTSELLER_LIMIT) => {
  const prevRankByBook = new Map(
    previousEntries.map((entry) => [String(entry.book?._id ?? entry.book), entry.rank])
  );

  return rankedEntries.slice(0, limit).map((entry, idx) => ({
    bookId: String(entry.bookId),
    rank: idx + 1,
    units: entry.units ?? 0,
    previousRank: prevRankByBook.has(String(entry.bookId))
      ? prevRankByBook.get(String(entry.bookId))
      : null,
  }));
};

const getBestsellers = async (req, res) => {
  try {
    const rawPeriod = req.query.period === undefined ? "week" : String(req.query.period).trim().toLowerCase();
    if (!PERIOD_DAYS[rawPeriod]) {
      return res.status(400).json({ message: "period must be 'week' or 'month'" });
    }

    const parsedLimit = parsePositiveInt(req.query.limit, DEFAULT_BESTSELLER_LIMIT);
    if (parsedLimit.invalid) {
      return res.status(400).json({ message: "Invalid limit" });
    }
    const clampedLimit = Math.min(parsedLimit.value, MAX_BESTSELLER_LIMIT);

    const now = new Date();
    const since = new Date(now.getTime() - PERIOD_DAYS[rawPeriod] * MS_PER_DAY);
    const currentWeek = startOfIsoWeek(now);
    const prevWeek = new Date(currentWeek.getTime() - 7 * MS_PER_DAY);
    const releasedFilter = {
      $or: [
        { releaseDate: { $exists: false } },
        { releaseDate: null },
        { releaseDate: { $lte: now } },
      ],
    };

    const [orders, prevSnapshot] = await Promise.all([
      Order.find({
        status: { $nin: ["cancelled", "Canceled"] },
        createdAt: { $gte: since },
      })
        .select("items.book items.qty book")
        .lean(),
      BestsellerSnapshot.findOne({ week: prevWeek }).lean(),
    ]);

    const tallied = tallyOrderUnits(orders);
    const talliedIds = tallied.map((t) => t.bookId);

    const orderedBooks = talliedIds.length
      ? await Book.find({ _id: { $in: talliedIds }, ...releasedFilter }).lean()
      : [];
    const bookMap = new Map(orderedBooks.map((b) => [String(b._id), b]));

    const combined = tallied.filter((t) => bookMap.has(t.bookId));

    // Fill remaining slots with top-rated released books when recent order volume is low.
    if (combined.length < clampedLimit) {
      const excludeIds = combined.map((c) => new mongoose.Types.ObjectId(c.bookId));
      const fallbackBooks = await Book.find({
        ...releasedFilter,
        ...(excludeIds.length && { _id: { $nin: excludeIds } }),
      })
        .sort({ ratingAverage: -1, ratingCount: -1, createdAt: -1 })
        .limit(clampedLimit - combined.length)
        .lean();

      for (const b of fallbackBooks) {
        const key = String(b._id);
        bookMap.set(key, b);
        combined.push({ bookId: key, units: 0 });
      }
    }

    const ranked = rankWithMovement(combined, prevSnapshot?.entries || [], clampedLimit);

    if (rawPeriod === "week" && ranked.length && clampedLimit >= DEFAULT_BESTSELLER_LIMIT) {
      await BestsellerSnapshot.updateOne(
        { week: currentWeek },
        {
          $set: {
            entries: ranked.map(({ bookId, rank, units }) => ({
              book: new mongoose.Types.ObjectId(bookId),
              rank,
              units,
            })),
          },
        },
        { upsert: true }
      ).catch((err) => {
        if (err.code !== 11000) throw err;
      });
    }

    return res.status(200).json({
      status: "Success",
      period: rawPeriod,
      data: ranked.map(({ bookId, rank, previousRank }) => ({
        book: bookMap.get(bookId),
        rank,
        previousRank,
      })),
    });
  } catch (err) {
    console.error("Error in bestsellers controller, getBestsellers:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getComingSoon = async (req, res) => {
  try {
    const parsedLimit = parsePositiveInt(req.query.limit, DEFAULT_COMING_SOON_LIMIT);
    if (parsedLimit.invalid) {
      return res.status(400).json({ message: "Invalid limit" });
    }
    const clampedLimit = Math.min(parsedLimit.value, MAX_COMING_SOON_LIMIT);

    const books = await Book.find({ releaseDate: { $gt: new Date() } })
      .sort({ releaseDate: 1 })
      .limit(clampedLimit)
      .lean();

    return res.status(200).json({
      status: "Success",
      data: books,
    });
  } catch (err) {
    console.error("Error in bestsellers controller, getComingSoon:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  getBestsellers,
  getComingSoon,
  startOfIsoWeek,
  tallyOrderUnits,
  rankWithMovement,
};
