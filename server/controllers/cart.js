const mongoose = require("mongoose");
const User = require("../models/user");
const Book = require("../models/book");
const Promo = require("../models/promo");
const Order = require("../models/order");
const { parsePositiveInt } = require("../utils/parse");

const CART_FORMATS = new Set(["hardcover", "paperback", "ebook"]);
const DEFAULT_FORMAT = "paperback";
const MAX_QTY = 99;
const FREE_SHIPPING_FROM = 499;
const SHIPPING_FEE = 49;
const GIFT_WRAP_FEE = 49;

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

const evaluatePromo = (promo, subtotal, { now = new Date(), userUsageCount = 0 } = {}) => {
  if (!promo) return { error: "That code isn't valid" };
  if (promo.activeFrom && now < new Date(promo.activeFrom)) {
    return { error: "That code isn't valid" };
  }
  if (promo.activeTo && now > new Date(promo.activeTo)) {
    return { error: "That code isn't valid" };
  }
  if (typeof promo.usageLimit === "number" && (promo.usedCount || 0) >= promo.usageLimit) {
    return { error: "That code isn't valid" };
  }
  if (typeof promo.perUserLimit === "number" && userUsageCount >= promo.perUserLimit) {
    return { error: "That code isn't valid" };
  }
  if (typeof promo.minSubtotal === "number" && promo.minSubtotal > 0 && subtotal < promo.minSubtotal) {
    return { error: `Minimum order ₹${promo.minSubtotal}` };
  }

  let rawDiscount;
  if (promo.type === "percent") {
    const pct = Math.min(Math.max(promo.value, 0), 100);
    rawDiscount = Math.round((subtotal * pct) / 100);
  } else if (promo.type === "flat") {
    rawDiscount = Math.round(Math.max(promo.value, 0));
  } else {
    return { error: "That code isn't valid" };
  }

  const capped =
    typeof promo.maxDiscount === "number"
      ? Math.min(rawDiscount, Math.max(promo.maxDiscount, 0))
      : rawDiscount;
  const discount = Math.max(0, Math.min(capped, subtotal));

  return { code: promo.code, discount };
};

const computeCartSummary = (
  lines = [],
  { promo = null, giftWrap = false, now = new Date(), userUsageCount = 0 } = {}
) => {
  let subtotal = 0;
  let count = 0;

  for (const line of lines) {
    if (line.selected === false) continue;
    subtotal += line.lineTotal;
    count += line.qty;
  }

  let discount = 0;
  let promoCode = null;
  if (count > 0 && promo) {
    const evaluated = evaluatePromo(promo, subtotal, { now, userUsageCount });
    if (!evaluated.error) {
      discount = evaluated.discount;
      promoCode = evaluated.code;
    }
  }

  const shipping = count === 0 || subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE;
  const giftWrapFee = giftWrap && count > 0 ? GIFT_WRAP_FEE : 0;
  const total = Math.max(0, subtotal - discount + shipping + giftWrapFee);

  return {
    subtotal,
    count,
    discount,
    promoCode,
    shipping,
    giftWrap: giftWrapFee,
    total,
  };
};

const getPromoUserUsageCount = async (userId, promo) => {
  if (!promo || typeof promo.perUserLimit !== "number") return 0;
  return Order.countDocuments({
    user: userId,
    promoCode: promo.code,
    status: { $ne: "cancelled" },
  });
};

const loadPopulatedCart = async (userId) => {
  const userData = await User.findById(userId).populate("cart.book").lean();
  if (!userData) return null;

  const { data } = formatCartResponse(userData.cart || []);
  const promo = userData.promoCode
    ? await Promo.findOne({ code: userData.promoCode }).lean()
    : null;
  const userUsageCount = await getPromoUserUsageCount(userId, promo);
  const summary = computeCartSummary(data, {
    promo,
    giftWrap: Boolean(userData.giftWrap),
    userUsageCount,
  });

  return {
    data,
    subtotal: summary.subtotal,
    giftWrap: Boolean(userData.giftWrap),
    summary,
  };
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

const upsertCartLine = (userData, book, { format, qty = 1, incrementExisting = true } = {}) => {
  const resolvedFormat = format || defaultFormatForBook(book);
  const existing = userData.cart.find(
    (line) => String(line.book) === String(book._id) && line.format === resolvedFormat
  );

  if (existing) {
    if (incrementExisting) {
      existing.qty = Math.min(existing.qty + qty, MAX_QTY);
    }
    existing.selected = true;
  } else {
    userData.cart.push({
      book: book._id,
      format: resolvedFormat,
      qty,
      selected: true,
      addedAt: new Date(),
    });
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

    upsertCartLine(userData, book, { format: parsed.format, qty: parsed.qty });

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

const updateCartOptions = async (req, res) => {
  try {
    if (typeof req.body?.giftWrap !== "boolean") {
      return res.status(400).json({ message: "giftWrap must be a boolean" });
    }

    const { id } = req.user;
    await normalizeLegacyCart(id);
    const updated = await User.findByIdAndUpdate(id, {
      $set: { giftWrap: req.body.giftWrap },
    });
    if (!updated) return res.status(404).json({ message: "User not found" });

    const cart = await loadPopulatedCart(id);
    return res.status(200).json({
      status: "Success",
      message: "Cart updated.",
      ...cart,
    });
  } catch (err) {
    console.error("Error in cart controller, updateCartOptions:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const applyCartPromo = async (req, res) => {
  try {
    const rawCode = req.body?.code;
    if (typeof rawCode !== "string" || !rawCode.trim()) {
      return res.status(400).json({ message: "That code isn't valid" });
    }
    const code = rawCode.trim().toUpperCase();

    const { id } = req.user;
    await normalizeLegacyCart(id);

    const [userData, promo] = await Promise.all([
      User.findById(id).populate("cart.book").lean(),
      Promo.findOne({ code }).lean(),
    ]);
    if (!userData) return res.status(404).json({ message: "User not found" });

    const { data, subtotal } = formatCartResponse(userData.cart || []);
    const selectedCount = data.reduce((n, l) => (l.selected ? n + l.qty : n), 0);
    if (selectedCount === 0) {
      return res.status(400).json({ message: "Select at least one book to apply a promo code" });
    }

    const userUsageCount = await getPromoUserUsageCount(id, promo);
    const evaluated = evaluatePromo(promo, subtotal, { userUsageCount });
    if (evaluated.error) {
      return res.status(400).json({ message: evaluated.error });
    }

    await User.updateOne({ _id: id }, { $set: { promoCode: evaluated.code } });
    const summary = computeCartSummary(data, {
      promo,
      giftWrap: Boolean(userData.giftWrap),
      userUsageCount,
    });

    return res.status(200).json({
      status: "Success",
      code: evaluated.code,
      discount: evaluated.discount,
      data,
      subtotal: summary.subtotal,
      giftWrap: Boolean(userData.giftWrap),
      summary,
    });
  } catch (err) {
    console.error("Error in cart controller, applyCartPromo:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const removeCartPromo = async (req, res) => {
  try {
    const { id } = req.user;
    await normalizeLegacyCart(id);
    const updated = await User.findByIdAndUpdate(id, {
      $set: { promoCode: null },
    });
    if (!updated) return res.status(404).json({ message: "User not found" });

    const cart = await loadPopulatedCart(id);
    return res.status(200).json({
      status: "Success",
      message: "Promo code removed.",
      ...cart,
    });
  } catch (err) {
    console.error("Error in cart controller, removeCartPromo:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  getCart,
  addToCart,
  updateCartLine,
  deleteCartLine,
  selectAllCart,
  updateCartOptions,
  applyCartPromo,
  removeCartPromo,
  normalizeLegacyCart,
  loadPopulatedCart,
  upsertCartLine,
  normalizeFormat,
  defaultFormatForBook,
  resolveLinePrice,
  formatCartResponse,
  evaluatePromo,
  computeCartSummary,
  parseAddPayload,
  parseUpdateLinePayload,
};
