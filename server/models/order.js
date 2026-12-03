const mongoose = require("mongoose");

const ORDER_STATUSES = [
  "placed",
  "packed",
  "shipped",
  "out-for-delivery",
  "delivered",
  "cancelled",
];

const PAYMENT_METHODS = ["upi", "card", "netbanking", "cod"];
const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"];

const orderItemSchema = new mongoose.Schema(
  {
    book: {
      type: mongoose.Types.ObjectId,
      ref: "books",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    author: {
      type: String,
      trim: true,
      default: "",
    },
    format: {
      type: String,
      trim: true,
      default: "paperback",
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    preorder: {
      type: Boolean,
      default: false,
    },
    releaseDate: {
      type: Date,
    },
  },
  { _id: false }
);

const shippingAddressSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true },
    line1: { type: String, trim: true },
    line2: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    phone: { type: String, trim: true },
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    method: {
      type: String,
      enum: PAYMENT_METHODS,
      default: "cod",
    },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "pending",
    },
    ref: {
      type: String,
      trim: true,
    },
  },
  { _id: false }
);

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ORDER_STATUSES,
      required: true,
    },
    at: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const order = new mongoose.Schema(
  {
    number: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      uppercase: true,
    },
    user: {
      type: mongoose.Types.ObjectId,
      ref: "user",
      required: true,
    },
    // Legacy single-book reference kept readable for pre-#19 orders.
    book: {
      type: mongoose.Types.ObjectId,
      ref: "books",
    },
    items: {
      type: [orderItemSchema],
      default: [],
    },
    subtotal: {
      type: Number,
      min: 0,
      default: 0,
    },
    discount: {
      type: Number,
      min: 0,
      default: 0,
    },
    promoCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },
    shipping: {
      type: Number,
      min: 0,
      default: 0,
    },
    giftWrap: {
      type: Number,
      min: 0,
      default: 0,
    },
    total: {
      type: Number,
      min: 0,
      default: 0,
    },
    shippingAddress: {
      type: shippingAddressSchema,
    },
    payment: {
      type: paymentSchema,
      default: () => ({ method: "cod", status: "pending" }),
    },
    status: {
      type: String,
      default: "placed",
      enum: ORDER_STATUSES,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
  },
  { timestamps: true }
);

order.index({ user: 1, createdAt: -1 });
order.index({ "items.book": 1, user: 1 });
order.index({ user: 1, promoCode: 1 });

const Order = mongoose.model("order", order);
Order.ORDER_STATUSES = ORDER_STATUSES;
Order.PAYMENT_METHODS = PAYMENT_METHODS;
Order.PAYMENT_STATUSES = PAYMENT_STATUSES;

module.exports = Order;
