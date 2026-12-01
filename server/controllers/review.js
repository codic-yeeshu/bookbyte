const mongoose = require("mongoose");
const Review = require("../models/review");
const Book = require("../models/book");
const Order = require("../models/order");

const MAX_QUOTE_LEN = 500;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

const parsePositiveInt = (raw, fallback) => {
  if (raw === undefined || raw === null || raw === "") return { value: fallback };
  if (typeof raw === "boolean") return { invalid: true };
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) return { invalid: true };
  return { value };
};

const extractReviewFields = (body = {}, { partial = false } = {}) => {
  const fields = {};

  if (body.rating !== undefined) {
    if (
      body.rating === null ||
      body.rating === "" ||
      typeof body.rating === "boolean"
    ) {
      return { error: "Rating must be an integer between 1 and 5" };
    }
    const rating = Number(body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return { error: "Rating must be an integer between 1 and 5" };
    }
    fields.rating = rating;
  } else if (!partial) {
    return { error: "Rating is required" };
  }

  if (body.quote !== undefined) {
    if (typeof body.quote !== "string") {
      return { error: "Quote must be a string" };
    }
    const quote = body.quote.trim();
    if (quote.length > MAX_QUOTE_LEN) {
      return { error: `Quote must be ${MAX_QUOTE_LEN} characters or fewer` };
    }
    fields.quote = quote;
  }

  if (partial && Object.keys(fields).length === 0) {
    return { error: "At least one field is required" };
  }

  return { fields };
};

const formatReview = (review) => ({
  _id: review._id,
  rating: review.rating,
  quote: review.quote || "",
  author: review.user?.username || "Reader",
  userId: review.user?._id ?? review.user,
  verifiedBuyer: Boolean(review.verifiedBuyer),
  createdAt: review.createdAt,
});

const syncBookRating = async (bookId) => {
  const [stats] = await Review.aggregate([
    { $match: { book: new mongoose.Types.ObjectId(bookId) } },
    { $group: { _id: null, count: { $sum: 1 }, avg: { $avg: "$rating" } } },
  ]);
  const ratingCount = stats?.count ?? 0;
  const ratingAverage = stats ? Math.round(stats.avg * 10) / 10 : 0;
  await Book.findByIdAndUpdate(bookId, { ratingAverage, ratingCount });
  return { ratingAverage, ratingCount };
};

const getBookReviews = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid book ID" });
    }

    const page = parsePositiveInt(req.query.page, 1);
    const limit = parsePositiveInt(req.query.limit, DEFAULT_LIMIT);
    if (page.invalid || limit.invalid) {
      return res.status(400).json({ message: "Invalid pagination parameters" });
    }
    const clampedLimit = Math.min(limit.value, MAX_LIMIT);

    const book = await Book.findById(id).select("ratingAverage ratingCount").lean();
    if (!book) {
      return res.status(404).json({ message: "Book not found" });
    }

    const skip = (page.value - 1) * clampedLimit;
    const [reviews, total] = await Promise.all([
      Review.find({ book: id })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(clampedLimit)
        .populate("user", "username")
        .lean(),
      Review.countDocuments({ book: id }),
    ]);

    return res.status(200).json({
      status: "Success",
      data: reviews.map(formatReview),
      page: page.value,
      limit: clampedLimit,
      total,
      ratingAverage: book.ratingAverage ?? 0,
      ratingCount: book.ratingCount ?? total,
    });
  } catch (err) {
    console.error("Error in review controller, getBookReviews:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const createReview = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid book ID" });
    }

    const { fields, error } = extractReviewFields(req.body);
    if (error) return res.status(400).json({ message: error });

    const bookExists = await Book.exists({ _id: id });
    if (!bookExists) {
      return res.status(404).json({ message: "Book not found" });
    }

    const hasDelivered = await Order.exists({
      user: req.user.id,
      book: id,
      status: "Delivered",
    });

    const created = await Review.create({
      book: id,
      user: req.user.id,
      ...fields,
      verifiedBuyer: Boolean(hasDelivered),
    });

    const [populated, stats] = await Promise.all([
      Review.findById(created._id).populate("user", "username").lean(),
      syncBookRating(id),
    ]);

    return res.status(201).json({
      status: "Success",
      message: "Review submitted",
      data: formatReview(populated),
      ...stats,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "You have already reviewed this book" });
    }
    console.error("Error in review controller, createReview:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updateReview = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid review ID" });
    }

    const { fields, error } = extractReviewFields(req.body, { partial: true });
    if (error) return res.status(400).json({ message: error });

    const existing = await Review.findById(id).lean();
    if (!existing) {
      return res.status(404).json({ message: "Review not found" });
    }

    const isOwner = String(existing.user) === String(req.user.id);
    if (!isOwner && req.user.role !== "admin") {
      return res.status(403).json({ message: "Not authorized to update this review" });
    }

    if (!existing.verifiedBuyer) {
      const hasDelivered = await Order.exists({
        user: existing.user,
        book: existing.book,
        status: "Delivered",
      });
      if (hasDelivered) fields.verifiedBuyer = true;
    }

    const updated = await Review.findByIdAndUpdate(id, fields, {
      new: true,
      runValidators: true,
    })
      .populate("user", "username")
      .lean();
    if (!updated) {
      return res.status(404).json({ message: "Review not found" });
    }

    const stats = await syncBookRating(existing.book);

    return res.status(200).json({
      status: "Success",
      message: "Review updated",
      data: formatReview(updated),
      ...stats,
    });
  } catch (err) {
    console.error("Error in review controller, updateReview:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const deleteReview = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid review ID" });
    }

    const existing = await Review.findById(id).lean();
    if (!existing) {
      return res.status(404).json({ message: "Review not found" });
    }

    const isOwner = String(existing.user) === String(req.user.id);
    if (!isOwner && req.user.role !== "admin") {
      return res.status(403).json({ message: "Not authorized to delete this review" });
    }

    await Review.findByIdAndDelete(id);
    const stats = await syncBookRating(existing.book);

    return res.status(200).json({
      status: "Success",
      message: "Review deleted",
      ...stats,
    });
  } catch (err) {
    console.error("Error in review controller, deleteReview:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  getBookReviews,
  createReview,
  updateReview,
  deleteReview,
  extractReviewFields,
  formatReview,
};
