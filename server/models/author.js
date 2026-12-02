const mongoose = require("mongoose");

const authorSchema = new mongoose.Schema(
  {
    name: {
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
    bio: {
      type: String,
      trim: true,
      default: "",
    },
    born: {
      type: String,
      trim: true,
    },
    died: {
      type: String,
      trim: true,
    },
    portraitUrl: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

authorSchema.index({ name: 1 });

module.exports = mongoose.model("author", authorSchema);
