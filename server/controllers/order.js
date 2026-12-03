const crypto = require("crypto");
const mongoose = require("mongoose");
const Order = require("../models/order");
const User = require("../models/user");
const Promo = require("../models/promo");
const {
  normalizeLegacyCart,
  formatCartResponse,
  computeCartSummary,
} = require("./cart");
const { parsePositiveInt } = require("../utils/parse");

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

const ORDER_STATUS_SET = new Set(Order.ORDER_STATUSES);
const PAYMENT_METHOD_SET = new Set(Order.PAYMENT_METHODS);

const LEGACY_STATUS_MAP = {
  "order placed": "placed",
  "out for delivery": "out-for-delivery",
  delivered: "delivered",
  canceled: "cancelled",
  cancelled: "cancelled",
};

const normalizeOrderStatus = (raw) => {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toLowerCase();
  if (ORDER_STATUS_SET.has(cleaned)) return cleaned;
  return LEGACY_STATUS_MAP[cleaned] || null;
};

const generateOrderNumber = () => `BB-${crypto.randomInt(10000, 100000)}`;

const parseCheckoutPayload = (body = {}, { fallbackName = "", fallbackAddress = "" } = {}) => {
  let shippingAddress;
  if (body.shippingAddress !== undefined && body.shippingAddress !== null) {
    if (typeof body.shippingAddress !== "object" || Array.isArray(body.shippingAddress)) {
      return { error: "shippingAddress must be an object" };
    }
    const addr = {};
    for (const key of ["name", "line1", "line2", "city", "state", "pincode", "phone"]) {
      if (body.shippingAddress[key] !== undefined && body.shippingAddress[key] !== null) {
        if (typeof body.shippingAddress[key] !== "string") {
          return { error: `shippingAddress.${key} must be a string` };
        }
        const trimmed = body.shippingAddress[key].trim();
        if (trimmed) addr[key] = trimmed;
      }
    }
    if (!addr.line1) {
      return { error: "shippingAddress.line1 is required" };
    }
    shippingAddress = addr;
  } else if (fallbackAddress) {
    shippingAddress = {
      ...(fallbackName && { name: fallbackName }),
      line1: fallbackAddress,
    };
  }

  let method = "cod";
  let ref;
  if (body.payment !== undefined && body.payment !== null) {
    if (typeof body.payment !== "object" || Array.isArray(body.payment)) {
      return { error: "payment must be an object" };
    }
    if (body.payment.method !== undefined && body.payment.method !== "") {
      const m = typeof body.payment.method === "string" ? body.payment.method.trim().toLowerCase() : "";
      if (!PAYMENT_METHOD_SET.has(m)) {
        return { error: `payment.method must be one of: ${Order.PAYMENT_METHODS.join(", ")}` };
      }
      method = m;
    }
    if (body.payment.ref !== undefined && body.payment.ref !== null) {
      if (typeof body.payment.ref !== "string") {
        return { error: "payment.ref must be a string" };
      }
      const trimmed = body.payment.ref.trim();
      if (trimmed) ref = trimmed;
    }
  }

  return {
    shippingAddress,
    payment: { method, status: "pending", ...(ref && { ref }) },
  };
};

const normalizeOrderItems = (order) => {
  if (Array.isArray(order.items) && order.items.length) {
    return order.items.map((item) => ({
      book: item.book?._id ?? item.book,
      title: item.title || item.book?.title || "Book",
      author: item.author || item.book?.author || "",
      format: item.format || "paperback",
      qty: item.qty >= 1 ? item.qty : 1,
      unitPrice: Number.isFinite(item.unitPrice) ? item.unitPrice : 0,
      preorder: Boolean(item.preorder),
      ...(item.releaseDate && { releaseDate: item.releaseDate }),
    }));
  }
  if (order.book) {
    const b = typeof order.book === "object" ? order.book : null;
    return [
      {
        book: b?._id ?? order.book,
        title: b?.title || "Book",
        author: b?.author || "",
        format: b?.format || "paperback",
        qty: 1,
        unitPrice: Number.isFinite(b?.price) ? b.price : 0,
      },
    ];
  }
  return [];
};

const formatOrder = (order) => {
  const items = normalizeOrderItems(order);
  const itemsSubtotal = items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
  const hasStoredTotals = Array.isArray(order.items) && order.items.length > 0;
  const subtotal = hasStoredTotals && Number.isFinite(order.subtotal) ? order.subtotal : itemsSubtotal;
  const discount = hasStoredTotals && Number.isFinite(order.discount) ? order.discount : 0;
  const shipping = hasStoredTotals && Number.isFinite(order.shipping) ? order.shipping : 0;
  const giftWrap = hasStoredTotals && Number.isFinite(order.giftWrap) ? order.giftWrap : 0;
  const total = hasStoredTotals && Number.isFinite(order.total) ? order.total : itemsSubtotal;
  const status = normalizeOrderStatus(order.status) || "placed";
  const number = order.number || `BB-${String(order._id).slice(-5).toUpperCase()}`;

  return {
    _id: order._id,
    number,
    user: order.user,
    items,
    subtotal,
    discount,
    promoCode: order.promoCode || null,
    shipping,
    giftWrap,
    total,
    shippingAddress: order.shippingAddress || null,
    payment: order.payment || { method: "cod", status: "pending" },
    status,
    statusHistory:
      Array.isArray(order.statusHistory) && order.statusHistory.length
        ? order.statusHistory
        : [{ status, at: order.createdAt || new Date() }],
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
};

const formatOrderSummary = (order) => {
  const full = formatOrder(order);
  return {
    _id: full._id,
    number: full.number,
    createdAt: full.createdAt,
    items: full.items,
    total: full.total,
    status: full.status,
  };
};

const countBooksBought = (orders = []) => {
  let total = 0;
  for (const o of orders) {
    const status = normalizeOrderStatus(o.status) || "placed";
    if (status === "cancelled") continue;
    if (Array.isArray(o.items) && o.items.length) {
      for (const item of o.items) {
        total += item.qty >= 1 ? item.qty : 1;
      }
    } else if (o.book) {
      total += 1;
    }
  }
  return total;
};

const createOrder = async (req, res) => {
  try {
    const { id } = req.user;
    await normalizeLegacyCart(id);

    const userData = await User.findById(id).populate("cart.book").lean();
    if (!userData) return res.status(404).json({ message: "User not found" });

    const defaultAddr =
      (userData.addresses || []).find((a) => a.isDefault) || userData.addresses?.[0];
    const parsed = parseCheckoutPayload(
      req.body?.shippingAddress
        ? req.body
        : {
            ...req.body,
            ...(defaultAddr && {
              shippingAddress: {
                name: defaultAddr.name || userData.name || userData.username,
                line1: defaultAddr.line1,
                line2: defaultAddr.line2,
                city: defaultAddr.city,
                state: defaultAddr.state,
                pincode: defaultAddr.pincode,
                phone: defaultAddr.phone,
              },
            }),
          },
      {
        fallbackName: userData.name || userData.username,
        fallbackAddress: userData.address,
      }
    );
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    const { data: lines } = formatCartResponse(userData.cart || []);
    const selectedLines = lines.filter((l) => l.selected);
    if (!selectedLines.length) {
      return res.status(400).json({ message: "Select at least one book to place an order" });
    }

    const promo = userData.promoCode
      ? await Promo.findOne({ code: userData.promoCode }).lean()
      : null;
    const userUsageCount =
      promo && typeof promo.perUserLimit === "number"
        ? await Order.countDocuments({
            user: id,
            promoCode: promo.code,
            status: { $ne: "cancelled" },
          })
        : 0;

    const summary = computeCartSummary(lines, {
      promo,
      giftWrap: Boolean(userData.giftWrap),
      userUsageCount,
    });

    const now = new Date();
    const items = selectedLines.map((l) => {
      const release = l.book.releaseDate ? new Date(l.book.releaseDate) : null;
      const isPreorder = Boolean(release && !Number.isNaN(release.getTime()) && release > now);
      return {
        book: l.book._id,
        title: l.book.title,
        author: l.book.author || "",
        format: l.format,
        qty: l.qty,
        unitPrice: l.unitPrice,
        preorder: isPreorder,
        ...(isPreorder && { releaseDate: release }),
      };
    });

    let created = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        created = await Order.create({
          number: generateOrderNumber(),
          user: id,
          items,
          subtotal: summary.subtotal,
          discount: summary.discount,
          promoCode: summary.promoCode,
          shipping: summary.shipping,
          giftWrap: summary.giftWrap,
          total: summary.total,
          shippingAddress: parsed.shippingAddress,
          payment: parsed.payment,
          status: "placed",
          statusHistory: [{ status: "placed", at: now }],
        });
        break;
      } catch (err) {
        if (err.code !== 11000 || attempt === 4) throw err;
      }
    }

    const orderedLineIds = selectedLines.map((l) => l._id);
    const postSaves = [
      User.updateOne(
        { _id: id },
        {
          $pull: { cart: { _id: { $in: orderedLineIds } } },
          $push: { orders: created._id },
          $set: { promoCode: null, giftWrap: false },
        }
      ),
    ];
    if (summary.promoCode) {
      postSaves.push(
        Promo.updateOne({ code: summary.promoCode }, { $inc: { usedCount: 1 } })
      );
    }
    await Promise.all(postSaves);

    return res.status(201).json({
      status: "Success",
      message: "Order placed successfully.",
      data: formatOrder(created.toObject()),
    });
  } catch (err) {
    console.error("Error in order controller, createOrder:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getMyOrders = async (req, res) => {
  try {
    const { id } = req.user;
    const page = parsePositiveInt(req.query.page, 1);
    const limit = parsePositiveInt(req.query.limit, DEFAULT_LIMIT);
    if (page.invalid || limit.invalid) {
      return res.status(400).json({ message: "Invalid pagination parameters" });
    }
    const clampedLimit = Math.min(limit.value, MAX_LIMIT);
    const skip = (page.value - 1) * clampedLimit;

    const [orders, total] = await Promise.all([
      Order.find({ user: id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(clampedLimit)
        .populate("book")
        .lean(),
      Order.countDocuments({ user: id }),
    ]);

    return res.status(200).json({
      status: "Success",
      data: orders.map(formatOrderSummary),
      page: page.value,
      limit: clampedLimit,
      total,
    });
  } catch (err) {
    console.error("Error in order controller, getMyOrders:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getOrderByNumber = async (req, res) => {
  try {
    const raw = (req.params.number || "").trim().replace(/^#/, "");
    if (!raw) {
      return res.status(400).json({ message: "Order number is required" });
    }

    let order = await Order.findOne({ number: raw.toUpperCase() })
      .populate("book")
      .populate("user", "username email")
      .lean();

    if (!order && mongoose.Types.ObjectId.isValid(raw)) {
      order = await Order.findById(raw)
        .populate("book")
        .populate("user", "username email")
        .lean();
    }

    if (!order && /^BB-[0-9A-F]{5}$/i.test(raw)) {
      const suffix = raw.slice(3).toUpperCase();
      const legacyFilter = {
        $or: [{ number: { $exists: false } }, { number: null }],
        ...(req.user.role !== "admin" && { user: req.user.id }),
      };
      const legacyOrders = await Order.find(legacyFilter)
        .populate("book")
        .populate("user", "username email")
        .lean();
      order = legacyOrders.find((o) => String(o._id).slice(-5).toUpperCase() === suffix) || null;
    }

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    const ownerId = String(order.user?._id ?? order.user);
    if (ownerId !== String(req.user.id) && req.user.role !== "admin") {
      return res.status(403).json({ message: "Not authorized to view this order" });
    }

    return res.status(200).json({
      status: "Success",
      data: formatOrder(order),
    });
  } catch (err) {
    console.error("Error in order controller, getOrderByNumber:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getAllOrders = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "You are not authorized to view all orders." });
    }

    const orders = await Order.find()
      .populate("user", "username email")
      .populate("book")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      status: "Success",
      data: orders.map(formatOrder),
    });
  } catch (err) {
    console.error("Error in order controller, getAllOrders:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updateStatus = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "You are not authorized to update orders" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid order ID" });
    }

    const nextStatus = normalizeOrderStatus(req.body?.status);
    if (!nextStatus) {
      return res.status(400).json({
        message: `Invalid status. Allowed values: ${Order.ORDER_STATUSES.join(", ")}`,
      });
    }

    const updatedOrder = await Order.findByIdAndUpdate(
      id,
      {
        $set: { status: nextStatus },
        $push: { statusHistory: { status: nextStatus, at: new Date() } },
      },
      { new: true, runValidators: true }
    )
      .populate("book")
      .populate("user", "username email")
      .lean();

    if (!updatedOrder) {
      return res.status(404).json({ message: "Order not found" });
    }

    return res.status(200).json({
      status: "Success",
      message: "Status updated successfully.",
      data: formatOrder(updatedOrder),
    });
  } catch (err) {
    console.error("Error in order controller, updateStatus:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  createOrder,
  getMyOrders,
  getOrderByNumber,
  getAllOrders,
  updateStatus,
  normalizeOrderStatus,
  parseCheckoutPayload,
  formatOrder,
  formatOrderSummary,
  countBooksBought,
};
