const mongoose = require("mongoose");
const User = require("../models/user");
const Book = require("../models/book");
const {
  normalizeLegacyCart,
  loadPopulatedCart,
  upsertCartLine,
  parseAddPayload,
} = require("./cart");

const FAVOURITE_LISTS = new Set(["saved", "want-to-read"]);
const DEFAULT_LIST = "saved";

const normalizeList = (raw) => {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase();
  return FAVOURITE_LISTS.has(cleaned) ? cleaned : null;
};

const isLegacyFavouriteEntry = (item) =>
  !item ||
  typeof item !== "object" ||
  item instanceof mongoose.Types.ObjectId ||
  !item.book;

const migrateLegacyFavouritesArray = (rawFavourites = [], fallbackDate = new Date()) => {
  if (!Array.isArray(rawFavourites) || !rawFavourites.length) {
    return { changed: false, normalized: [] };
  }
  const hasLegacy = rawFavourites.some(isLegacyFavouriteEntry);
  if (!hasLegacy) return { changed: false, normalized: rawFavourites };

  const seen = new Set();
  const normalized = [];

  for (const item of rawFavourites) {
    const isSubdoc = !isLegacyFavouriteEntry(item);
    const rawId = isSubdoc ? item.book : item;
    if (!rawId || !mongoose.Types.ObjectId.isValid(rawId)) continue;

    const key = String(rawId);
    if (seen.has(key)) continue;
    seen.add(key);

    const oid = new mongoose.Types.ObjectId(rawId);
    if (isSubdoc) {
      normalized.push({
        book: oid,
        savedAt: item.savedAt ? new Date(item.savedAt) : fallbackDate,
        list: normalizeList(item.list) || DEFAULT_LIST,
        ...(typeof item.stockAtSave === "number" && { stockAtSave: item.stockAtSave }),
      });
    } else {
      normalized.push({
        book: oid,
        savedAt: fallbackDate,
        list: DEFAULT_LIST,
      });
    }
  }

  return { changed: true, normalized };
};

// Lazily migrate legacy User.favourites arrays of plain book ObjectIds into sub-documents.
const normalizeLegacyFavourites = async (userId) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) return;
  const oid = new mongoose.Types.ObjectId(userId);
  const raw = await User.collection.findOne(
    { _id: oid },
    { projection: { favourites: 1, updatedAt: 1 } }
  );
  if (!raw || !Array.isArray(raw.favourites) || !raw.favourites.length) return;

  const fallbackDate = raw.updatedAt ? new Date(raw.updatedAt) : new Date();
  const { changed, normalized } = migrateLegacyFavouritesArray(raw.favourites, fallbackDate);
  if (!changed) return;

  await User.collection.updateOne({ _id: oid }, { $set: { favourites: normalized } });
};

const formatFavouritesResponse = (rawFavourites = []) => {
  const items = [];
  let backInStockCount = 0;

  for (let i = rawFavourites.length - 1; i >= 0; i--) {
    const entry = rawFavourites[i];
    if (!entry?.book || typeof entry.book !== "object") continue;
    const book = entry.book;
    const onSale = typeof book.mrp === "number" && book.mrp > book.price;
    const backInStock =
      entry.stockAtSave === 0 && typeof book.stock === "number" && book.stock > 0;
    if (backInStock) backInStockCount++;

    items.push({
      book,
      savedAt: entry.savedAt || null,
      list: normalizeList(entry.list) || DEFAULT_LIST,
      onSale,
      backInStock,
    });
  }

  return { data: items, backInStockCount };
};

const addBookToFavourite = async (req, res) => {
  try {
    const { bookId, list: rawList } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(bookId)) {
      return res.status(400).json({ message: "Invalid book ID" });
    }
    let list = DEFAULT_LIST;
    if (rawList !== undefined && rawList !== null && rawList !== "") {
      list = normalizeList(rawList);
      if (!list) {
        return res.status(400).json({ message: "list must be 'saved' or 'want-to-read'" });
      }
    }

    const { id } = req.user;
    await normalizeLegacyFavourites(id);

    const [userData, book] = await Promise.all([
      User.findById(id),
      Book.findById(bookId).select("stock").lean(),
    ]);
    if (!userData) return res.status(404).json({ message: "User not found" });
    if (!book) return res.status(404).json({ message: "Book not found" });

    const alreadySaved = userData.favourites.some((f) => String(f.book) === String(bookId));
    if (alreadySaved) {
      return res.status(200).json({ msg: "Book is already in Favourites." });
    }

    const entry = {
      book: bookId,
      savedAt: new Date(),
      list,
      ...(typeof book.stock === "number" && { stockAtSave: book.stock }),
    };
    userData.favourites.push(entry);
    await userData.save();

    return res.status(200).json({ msg: "Book added to Favourites.", data: entry });
  } catch (err) {
    console.error("Error in favourite controller, addBookToFavourite:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const removeBookFromFavourite = async (req, res) => {
  try {
    const { bookId } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(bookId)) {
      return res.status(400).json({ message: "Invalid book ID" });
    }

    const { id } = req.user;
    await normalizeLegacyFavourites(id);

    const oid = new mongoose.Types.ObjectId(bookId);
    await User.findByIdAndUpdate(id, { $pull: { favourites: { book: oid } } });

    return res.status(200).json({ msg: "Book removed from Favourites." });
  } catch (err) {
    console.error("Error in favourite controller, removeBookFromFavourite:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getFavouriteBooks = async (req, res) => {
  try {
    const { id } = req.user;
    await normalizeLegacyFavourites(id);

    const userData = await User.findById(id)
      .select("favourites lastSeenFavouritesAt")
      .populate("favourites.book")
      .lean();
    if (!userData) return res.status(404).json({ message: "User not found" });

    const formatted = formatFavouritesResponse(userData.favourites);
    const previousLastSeenAt = userData.lastSeenFavouritesAt || null;

    await User.updateOne({ _id: id }, { $set: { lastSeenFavouritesAt: new Date() } });

    return res.status(200).json({
      status: "Success",
      ...formatted,
      lastSeenFavouritesAt: previousLastSeenAt,
    });
  } catch (err) {
    console.error("Error in favourite controller, getFavouriteBooks:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updateFavouriteList = async (req, res) => {
  try {
    const { bookId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(bookId)) {
      return res.status(400).json({ message: "Invalid book ID" });
    }
    const list = normalizeList(req.body?.list);
    if (!list) {
      return res.status(400).json({ message: "list must be 'saved' or 'want-to-read'" });
    }

    const { id } = req.user;
    await normalizeLegacyFavourites(id);

    const userData = await User.findById(id);
    if (!userData) return res.status(404).json({ message: "User not found" });

    const entry = userData.favourites.find((f) => String(f.book) === String(bookId));
    if (!entry) return res.status(404).json({ message: "Book not found in favourites" });

    entry.list = list;
    await userData.save();

    return res.status(200).json({
      status: "Success",
      message: "Favourite list updated.",
      data: { book: bookId, list },
    });
  } catch (err) {
    console.error("Error in favourite controller, updateFavouriteList:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const moveFavouriteToBag = async (req, res) => {
  try {
    const { bookId } = req.params;
    const parsed = parseAddPayload({
      bookId,
      format: req.body?.format,
      qty: req.body?.qty,
    });
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    const { id } = req.user;
    await Promise.all([normalizeLegacyCart(id), normalizeLegacyFavourites(id)]);

    const [userData, book] = await Promise.all([
      User.findById(id),
      Book.findById(bookId).select("format editions").lean(),
    ]);
    if (!userData) return res.status(404).json({ message: "User not found" });
    if (!book) return res.status(404).json({ message: "Book not found" });

    upsertCartLine(userData, book, {
      format: parsed.format,
      qty: parsed.qty,
      incrementExisting: req.body?.qty !== undefined,
    });
    userData.favourites = userData.favourites.filter(
      (f) => String(f.book) !== String(bookId)
    );
    await userData.save();

    const cart = await loadPopulatedCart(id);
    return res.status(200).json({
      status: "Success",
      message: "Book moved to bag.",
      ...cart,
    });
  } catch (err) {
    console.error("Error in favourite controller, moveFavouriteToBag:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  addBookToFavourite,
  removeBookFromFavourite,
  getFavouriteBooks,
  updateFavouriteList,
  moveFavouriteToBag,
  normalizeLegacyFavourites,
  normalizeList,
  migrateLegacyFavouritesArray,
  formatFavouritesResponse,
};
