const mongoose = require("mongoose");

const curationListSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    number: {
      type: Number,
      required: true,
      min: 1,
    },
    activeFrom: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

curationListSchema.index({ activeFrom: -1, number: -1 });

module.exports = mongoose.model("curationList", curationListSchema);
