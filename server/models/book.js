const mongoose = require("mongoose");

const editionSchema = new mongoose.Schema(
  {
    format: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    note: { type: String, trim: true },
  },
  { _id: false }
);

const book = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    subtitle: {
      type: String,
      trim: true,
    },
    author: {
      type: String,
      required: true,
    },
    authorRef: {
      type: mongoose.Types.ObjectId,
      ref: "author",
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    mrp: {
      type: Number,
      min: 0,
    },
    desc: {
      type: String,
      required: true,
    },
    language: {
      type: String,
      required: true,
    },
    genres: {
      type: [{ type: String, trim: true, lowercase: true }],
      default: [],
    },
    format: {
      type: String,
      enum: ["paperback", "hardcover", "ebook", "audiobook"],
    },
    editions: {
      type: [editionSchema],
      default: [],
    },
    pages: {
      type: Number,
      min: 1,
    },
    stock: {
      type: Number,
      min: 0,
    },
    publisher: {
      type: String,
      trim: true,
    },
    publishedYear: {
      type: Number,
    },
    editionYear: {
      type: Number,
    },
    releaseDate: {
      type: Date,
    },
    isbn: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    isbn13: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    dimensions: {
      type: String,
      trim: true,
    },
    tags: {
      type: [{ type: String, trim: true }],
      default: [],
    },
    ratingAverage: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

book.index({ title: "text", author: "text", desc: "text" });
book.index({ price: 1 });
book.index({ createdAt: -1 });
book.index({ ratingAverage: -1 });
book.index({ authorRef: 1 });
book.index({ releaseDate: 1 });

module.exports = mongoose.model("books", book);
