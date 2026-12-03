const mongoose = require("mongoose");
const { AUTH_TOKEN_TYPE_LIST } = require("../constants/auth");

const authTokenSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    type: {
      type: String,
      enum: AUTH_TOKEN_TYPE_LIST,
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
authTokenSchema.index({ user: 1, type: 1, usedAt: 1 });

module.exports = mongoose.model("authToken", authTokenSchema);
