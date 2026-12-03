const mongoose = require("mongoose");

const { TASTE_FORMAT_LIST, TASTE_LENGTH_LIST } = require("../constants/recommendations");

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

const addressSchema = new mongoose.Schema({
  label: {
    type: String,
    trim: true,
    default: "Home",
  },
  name: {
    type: String,
    trim: true,
    default: "",
  },
  line1: {
    type: String,
    required: true,
    trim: true,
  },
  line2: {
    type: String,
    trim: true,
    default: "",
  },
  city: {
    type: String,
    trim: true,
    default: "",
  },
  state: {
    type: String,
    trim: true,
    default: "",
  },
  pincode: {
    type: String,
    trim: true,
    default: "",
  },
  phone: {
    type: String,
    trim: true,
    default: "",
  },
  isDefault: {
    type: Boolean,
    default: false,
  },
});

const paymentMethodSchema = new mongoose.Schema({
  type: {
    type: String,
    required: true,
    enum: ["upi", "card"],
  },
  label: {
    type: String,
    trim: true,
    default: "",
  },
  last4: {
    type: String,
    trim: true,
  },
  vpa: {
    type: String,
    trim: true,
  },
  // Gateway token only — raw card numbers are never stored.
  token: {
    type: String,
    trim: true,
    select: false,
  },
  isDefault: {
    type: Boolean,
    default: false,
  },
});

const user = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
    },
    name: {
      type: String,
      trim: true,
      default: "",
    },
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    emailVerified: {
      type: Boolean,
      default: true,
    },
    password: {
      type: String,
      default: null,
    },
    googleId: {
      type: String,
      sparse: true,
      unique: true,
    },
    favouriteGenres: {
      type: [String],
      default: [],
    },
    favouriteAuthors: {
      type: [String],
      default: [],
    },
    tastePreferences: {
      format: {
        type: String,
        enum: TASTE_FORMAT_LIST,
        default: "",
      },
      length: {
        type: String,
        enum: TASTE_LENGTH_LIST,
        default: "",
      },
    },
    address: {
      type: String,
      default: "",
    },
    addresses: {
      type: [addressSchema],
      default: [],
    },
    paymentMethods: {
      type: [paymentMethodSchema],
      default: [],
    },
    preferences: {
      theme: {
        type: String,
        enum: ["light", "dark", "system"],
        default: "system",
      },
      newsletter: {
        type: Boolean,
        default: false,
      },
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
