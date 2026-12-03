const mongoose = require("mongoose");
const { POST_KIND_LIST, POST_STATUS_LIST } = require("../constants/journal");

const postSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    kind: {
      type: String,
      required: true,
      enum: POST_KIND_LIST,
    },
    dek: {
      type: String,
      trim: true,
      default: "",
    },
    body: {
      type: String,
      default: "",
    },
    readMinutes: {
      type: Number,
      default: 1,
      min: 1,
    },
    heroImageUrl: {
      type: String,
      trim: true,
      default: "",
    },
    author: {
      name: {
        type: String,
        trim: true,
        default: "",
      },
      user: {
        type: mongoose.Types.ObjectId,
        ref: "user",
      },
    },
    books: {
      type: [
        {
          type: mongoose.Types.ObjectId,
          ref: "books",
        },
      ],
      default: [],
    },
    featured: {
      type: Boolean,
      default: false,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: POST_STATUS_LIST,
      default: "draft",
    },
  },
  { timestamps: true }
);

postSchema.index({ status: 1, publishedAt: -1, createdAt: -1 });
postSchema.index({ status: 1, kind: 1, publishedAt: -1 });
postSchema.index({ status: 1, featured: 1, publishedAt: -1 });

module.exports = mongoose.model("post", postSchema);
