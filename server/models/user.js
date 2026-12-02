const mongoose = require("mongoose");

const cartLineSchema = new mongoose.Schema({
  book: {
    type: mongoose.Types.ObjectId,
    ref: "books",
    required: true,
  },
  format: {
    type: String,
    enum: ["hardcover", "paperback", "ebook"],
    default: "paperback",
  },
  qty: {
    type: Number,
    default: 1,
    min: 1,
  },
  selected: {
    type: Boolean,
    default: true,
  },
  addedAt: {
    type: Date,
    default: Date.now,
  },
});

const favouriteSchema = new mongoose.Schema(
  {
    book: {
      type: mongoose.Types.ObjectId,
      ref: "books",
      required: true,
    },
    savedAt: {
      type: Date,
      default: Date.now,
    },
    list: {
      type: String,
      enum: ["saved", "want-to-read"],
      default: "saved",
    },
    stockAtSave: {
      type: Number,
      min: 0,
    },
  },
  { _id: false }
);

const user = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
    },
    password: {
      type: String,
      required: true,
    },
    address: {
      type: String,
      required: true,
    },
    avatar: {
      type: String,
      default: "https://cdn-icons.png.flaticon.com/128/3177/3177440.png",
    },
    role: {
      type: String,
      default: "user",
      enum: ["user", "admin"],
    },
    favourites: {
      type: [favouriteSchema],
      default: [],
    },
    lastSeenFavouritesAt: {
      type: Date,
    },
    cart: {
      type: [cartLineSchema],
      default: [],
    },
    promoCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },
    giftWrap: {
      type: Boolean,
      default: false,
    },
    orders: [
      {
        type: mongoose.Types.ObjectId,
        ref: "order",
      },
    ],
  },
  { timestamps: true }
);

user.index({ "favourites.book": 1 });
user.index({ "cart.book": 1 });

const User = mongoose.model("user", user);
module.exports = User;
