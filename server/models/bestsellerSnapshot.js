const mongoose = require("mongoose");

const snapshotEntrySchema = new mongoose.Schema(
  {
    book: {
      type: mongoose.Types.ObjectId,
      ref: "books",
      required: true,
    },
    rank: {
      type: Number,
      required: true,
      min: 1,
    },
    units: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const bestsellerSnapshotSchema = new mongoose.Schema(
  {
    week: {
      type: Date,
      required: true,
      unique: true,
    },
    entries: {
      type: [snapshotEntrySchema],
      default: [],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("bestsellerSnapshot", bestsellerSnapshotSchema);
