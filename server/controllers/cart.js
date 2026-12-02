const mongoose = require("mongoose");
const User = require("../models/user");
const Book = require("../models/book");
const { parsePositiveInt } = require("../utils/parse");

const CART_FORMATS = new Set(["hardcover", "paperback", "ebook"]);
const DEFAULT_FORMAT = "paperback";
const MAX_QTY = 99;

const normalizeFormat = (raw) => {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase();
  return CART_FORMATS.has(cleaned) ? cleaned : null;
};

const defaultFormatForBook = (book) => {
  const direct = normalizeFormat(book?.format);
  if (direct) return direct;
  for (const ed of book?.editions || []) {
    const edFmt = normalizeFormat(ed?.format);
    if (edFmt) return edFmt;
  }
  return DEFAULT_FORMAT;
};

const resolveLinePrice = (book, format) => {
  const match = (book?.editions || []).find(
    (ed) => typeof ed?.format === "string" && ed.format.trim().toLowerCase() === format
  );
  return match && Number.isFinite(match.price) ? match.price : (book?.price ?? 0);
};

const formatCartResponse = (rawLines = []) => {
  const lines = [];
  let subtotal = 0;

  for (let i = rawLines.length - 1; i >= 0; i--) {
    const line = rawLines[i];
    if (!line?.book || typeof line.book !== "object") continue;
    const qty = line.qty >= 1 ? line.qty : 1;
    const format = normalizeFormat(line.format) || defaultFormatForBook(line.book);
    const selected = line.selected !== false;
    const unitPrice = resolveLinePrice(line.book, format);
    const lineTotal = unitPrice * qty;
    if (selected) subtotal += lineTotal;

    lines.push({
      _id: line._id,
      book: line.book,
      format,
      qty,
      selected,
      unitPrice,
      lineTotal,
      addedAt: line.addedAt,
    });
  }

  return { data: lines, subtotal };
};

// Lazily migrate legacy User.cart arrays of plain book ObjectIds into line sub-documents.
const normalizeLegacyCart = async (userId) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) return;
  const oid = new mongoose.Types.ObjectId(userId);
  const raw = await User.collection.findOne({ _id: oid }, { projection: { cart: 1 } });
  if (!raw || !Array.isArray(raw.cart) || !raw.cart.length) return;

  const hasLegacy = raw.cart.some(
    (item) => !item || typeof item !== "object" || item instanceof mongoose.Types.ObjectId || !item.book
  );
  if (!hasLegacy) return;

  const legacyIds = [];
  for (const item of raw.cart) {
    const id = item && typeof item === "object" && item.book ? null : item;
    if (id && mongoose.Types.ObjectId.isValid(id)) {
      legacyIds.push(new mongoose.Types.ObjectId(id));
    }
  }

  const books = legacyIds.length
    ? await Book.find({ _id: { $in: legacyIds } }).select("format editions").lean()
    : [];
  const bookMap = new Map(books.map((b) => [String(b._id), b]));

  const merged = new Map();
  for (const item of raw.cart) {
    let bookId;
    let format;
    let qty = 1;
    let selected = true;
    let addedAt = new Date();
    let _id = new mongoose.Types.ObjectId();

    if (item && typeof item === "object" && !(item instanceof mongoose.Types.ObjectId) && item.book) {
      if (!mongoose.Types.ObjectId.isValid(item.book)) continue;
      bookId = new mongoose.Types.ObjectId(item.book);
      format = normalizeFormat(item.format) || DEFAULT_FORMAT;
      qty = Number.isInteger(item.qty) && item.qty >= 1 ? Math.min(item.qty, MAX_QTY) : 1;
      selected = item.selected !== false;
      addedAt = item.addedAt || addedAt;
      _id = item._id || _id;
    } else if (item && mongoose.Types.ObjectId.isValid(item)) {
      bookId = new mongoose.Types.ObjectId(item);
      format = defaultFormatForBook(bookMap.get(String(bookId)));
    } else {
      continue;
    }

    const key = `${bookId}:${format}`;
    if (merged.has(key)) {
      merged.get(key).qty = Math.min(merged.get(key).qty + qty, MAX_QTY);
    } else {
      merged.set(key, { _id, book: bookId, format, qty, selected, addedAt });
    }
  }

  await User.collection.updateOne({ _id: oid }, { $set: { cart: [...merged.values()] } });
};

const loadPopulatedCart = async (userId) => {
  const userData = await User.findById(userId).populate("cart.book").lean();
  if (!userData) return null;
  return formatCartResponse(userData.cart || []);
};

const parseAddPayload = (body = {}) => {
  const { bookId } = body;
  if (!mongoose.Types.ObjectId.isValid(bookId)) {
    return { error: "Invalid book ID" };
  }

  let format;
  if (body.format !== undefined && body.format !== "") {
    format = normalizeFormat(body.format);
    if (!format) return { error: "Invalid format" };
  }

  const parsedQty = parsePositiveInt(body.qty, 1);
  if (parsedQty.invalid || parsedQty.value > MAX_QTY) {
    return { error: `Quantity must be an integer between 1 and ${MAX_QTY}` };
  }

  return { bookId, format, qty: parsedQty.value };
};

const parseUpdateLinePayload = (body = {}) => {
  const patch = {};

  if (body.qty !== undefined) {
    const parsedQty = parsePositiveInt(body.qty, null);
    if (parsedQty.invalid || parsedQty.value === null || parsedQty.value > MAX_QTY) {
      return { error: `Quantity must be an integer between 1 and ${MAX_QTY}` };
    }
    patch.qty = parsedQty.value;
  }

  if (body.selected !== undefined) {
    if (typeof body.selected !== "boolean") {
      return { error: "selected must be a boolean" };
    }
    patch.selected = body.selected;
  }

  if (body.format !== undefined) {
    const format = normalizeFormat(body.format);
    if (!format) return { error: "Invalid format" };
    patch.format = format;
  }

  if (Object.keys(patch).length === 0) {
    return { error: "At least one field (qty, selected, format) is required" };
  }

  return { patch };
};

const getCart = async (req, res) => {
  try {
    const { id } = req.user;
    await normalizeLegacyCart(id);
    const cart = await loadPopulatedCart(id);
    if (!cart) return res.status(404).json({ message: "User not found" });
    return res.status(200).json({ status: "Success", ...cart });
  } catch (err) {
    console.error("Error in cart controller, getCart:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const addToCart = async (req, res) => {
  try {
    const parsed = parseAddPayload(req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    const { id } = req.user;
    await normalizeLegacyCart(id);

    const [userData, book] = await Promise.all([
      User.findById(id),
      Book.findById(parsed.bookId).select("format editions").lean(),
    ]);
    if (!userData) return res.status(404).json({ message: "User not found" });
    if (!book) return res.status(404).json({ message: "Book not found" });

    const format = parsed.format || defaultFormatForBook(book);
    const existing = userData.cart.find(
      (line) => String(line.book) === String(parsed.bookId) && line.format === format
    );

    if (existing) {
      existing.qty = Math.min(existing.qty + parsed.qty, MAX_QTY);
      existing.selected = true;
    } else {
      userData.cart.push({
        book: parsed.bookId,
        format,
        qty: parsed.qty,
        selected: true,
        addedAt: new Date(),
      });
    }

    await userData.save();
    const cart = await loadPopulatedCart(id);
    return res.status(200).json({
      status: "Success",
      message: "Book added to Cart.",
      ...cart,
    });
  } catch (err) {
    console.error("Error in cart controller, addToCart:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updateCartLine = async (req, res) => {
  try {
    const { lineId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(lineId)) {
      return res.status(400).json({ message: "Invalid cart line ID" });
    }
    const { patch, error } = parseUpdateLinePayload(req.body);
    if (error) return res.status(400).json({ message: error });

    const { id } = req.user;
    await normalizeLegacyCart(id);
    const userData = await User.findById(id);
    if (!userData) return res.status(404).json({ message: "User not found" });

    const line = userData.cart.id(lineId);
    if (!line) return res.status(404).json({ message: "Cart line not found" });

    const targetQty = patch.qty ?? line.qty;
    const targetSelected = patch.selected ?? line.selected;

    if (patch.format && patch.format !== line.format) {
      // Keep { book, format } unique by merging into an existing sibling line if present.
      const sibling = userData.cart.find(
        (l) =>
          String(l._id) !== String(line._id) &&
          String(l.book) === String(line.book) &&
          l.format === patch.format
      );
      if (sibling) {
        sibling.qty = Math.min(sibling.qty + targetQty, MAX_QTY);
        if (patch.selected !== undefined) sibling.selected = targetSelected;
        line.deleteOne();
      } else {
        line.format = patch.format;
        line.qty = targetQty;
        line.selected = targetSelected;
      }
    } else {
      line.qty = targetQty;
      line.selected = targetSelected;
    }

    await userData.save();
    const cart = await loadPopulatedCart(id);
    return res.status(200).json({
      status: "Success",
      message: "Cart updated.",
      ...cart,
    });
  } catch (err) {
    console.error("Error in cart controller, updateCartLine:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const deleteCartLine = async (req, res) => {
  try {
    const { lineId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(lineId)) {
      return res.status(400).json({ message: "Invalid cart line ID" });
    }

    const { id } = req.user;
    await normalizeLegacyCart(id);
    const userData = await User.findById(id);
    if (!userData) return res.status(404).json({ message: "User not found" });

    const line = userData.cart.id(lineId);
    if (!line) return res.status(404).json({ message: "Cart line not found" });

    line.deleteOne();
    await userData.save();

    const cart = await loadPopulatedCart(id);
    return res.status(200).json({
      status: "Success",
      message: "Book removed from Cart.",
      ...cart,
    });
  } catch (err) {
    console.error("Error in cart controller, deleteCartLine:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const selectAllCart = async (req, res) => {
  try {
    if (typeof req.body?.selected !== "boolean") {
      return res.status(400).json({ message: "selected must be a boolean" });
    }

    const { id } = req.user;
    await normalizeLegacyCart(id);
    const userData = await User.findById(id);
    if (!userData) return res.status(404).json({ message: "User not found" });

    for (const line of userData.cart) {
      line.selected = req.body.selected;
    }
    await userData.save();

    const cart = await loadPopulatedCart(id);
    return res.status(200).json({
      status: "Success",
      message: "Cart selection updated.",
      ...cart,
    });
  } catch (err) {
    console.error("Error in cart controller, selectAllCart:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

// Legacy endpoints kept working for backwards compatibility.
const addBookToCart = async (req, res) => {
  try {
    const { bookId } = req.body;
    if (!mongoose.Types.ObjectId.isValid(bookId))
      return res.status(400).json({ message: "Invalid book ID" });
    const { id } = req.user;
    await normalizeLegacyCart(id);

    const [userData, book] = await Promise.all([
      User.findById(id),
      Book.findById(bookId).select("format editions").lean(),
    ]);
    if (!userData) return res.status(404).json({ message: "User not found" });
    if (!book) return res.status(404).json({ message: "Book not found" });

    const isBookinCart = userData.cart.some((line) => String(line.book) === String(bookId));
    if (isBookinCart)
      return res.status(200).json({ msg: "Book is already in Cart." });

    userData.cart.push({
      book: bookId,
      format: defaultFormatForBook(book),
      qty: 1,
      selected: true,
      addedAt: new Date(),
    });
    await userData.save();
    return res.status(200).json({ msg: "Book added to Cart." });
  } catch (err) {
    console.error("Error occurred in file: cart Controller, function: addBookToCart -", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const removeBookFromCart = async (req, res) => {
  try {
    const { bookId } = req.body;
    if (!mongoose.Types.ObjectId.isValid(bookId))
      return res.status(400).json({ message: "Invalid book ID" });
    const { id } = req.user;
    await normalizeLegacyCart(id);

    await User.findByIdAndUpdate(id, { $pull: { cart: { book: bookId } } });
    return res.status(200).json({ msg: "Book removed from Cart." });
  } catch (err) {
    console.error("Error occurred in file: cart Controller, function: removeBookFromCart -", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getCartBooks = async (req, res) => {
  try {
    const { id } = req.user;
    await normalizeLegacyCart(id);
    const cart = await loadPopulatedCart(id);
    if (!cart) return res.status(404).json({ message: "User not found" });
    return res.status(200).json({
      status: "Success",
      data: cart.data.map((line) => line.book),
    });
  } catch (err) {
    console.error("Error occurred in file: cart Controller, function: getCartBooks -", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  getCart,
  addToCart,
  updateCartLine,
  deleteCartLine,
  selectAllCart,
  addBookToCart,
  removeBookFromCart,
  getCartBooks,
  normalizeLegacyCart,
  normalizeFormat,
  defaultFormatForBook,
  resolveLinePrice,
  formatCartResponse,
  parseAddPayload,
  parseUpdateLinePayload,
};
