const mongoose = require("mongoose");

const collectionSchema = new mongoose.Schema(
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
    description: {
      type: String,
      trim: true,
      default: "",
    },
    blurb: {
      type: String,
      trim: true,
      default: "",
    },
    curator: {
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
    featuredFrom: {
      type: Date,
    },
    featuredTo: {
      type: Date,
    },
    position: {
      type: Number,
      default: 0,
    },
    published: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

collectionSchema.index({ published: 1, position: 1, createdAt: -1 });
collectionSchema.index({ published: 1, featuredFrom: 1, featuredTo: 1 });

module.exports = mongoose.model("collection", collectionSchema);
