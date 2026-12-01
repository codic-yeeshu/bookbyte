const mongoose = require("mongoose");

const pickSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: ["editors-pick", "staff-pick", "new-notable"],
    },
    book: {
      type: mongoose.Types.ObjectId,
      ref: "books",
      required: true,
    },
    staff: {
      name: { type: String, trim: true },
      desk: { type: String, trim: true },
    },
    quote: {
      type: String,
      trim: true,
    },
    shortQuote: {
      type: String,
      trim: true,
    },
    notes: {
      type: String,
      trim: true,
    },
    label: {
      type: String,
      trim: true,
    },
    subtitle: {
      type: String,
      trim: true,
    },
    position: {
      type: Number,
      default: 0,
    },
    activeFrom: {
      type: Date,
    },
    activeTo: {
      type: Date,
    },
  },
  { timestamps: true }
);

pickSchema.index({ type: 1, position: 1, createdAt: -1 });

module.exports = mongoose.model("pick", pickSchema);
