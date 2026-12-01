const mongoose = require("mongoose");
const Genre = require("../models/genre");
const Book = require("../models/book");

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const toSlug = (value) =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const extractGenreFields = (body = {}, { partial = false } = {}) => {
  const fields = {};

  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return { error: "Genre name is required" };
    }
    fields.name = body.name.trim();
  } else if (!partial) {
    return { error: "Genre name is required" };
  }

  if (body.slug !== undefined) {
    if (typeof body.slug !== "string") return { error: "Invalid genre slug" };
    const slug = toSlug(body.slug);
    if (!SLUG_PATTERN.test(slug)) return { error: "Invalid genre slug" };
    fields.slug = slug;
  } else if (!partial) {
    const slug = toSlug(fields.name);
    if (!SLUG_PATTERN.test(slug)) return { error: "Invalid genre slug" };
    fields.slug = slug;
  }

  if (body.order !== undefined) {
    if (
      body.order === null ||
      body.order === "" ||
      typeof body.order === "boolean"
    ) {
      return { error: "Invalid genre order" };
    }
    const order = Number(body.order);
    if (!Number.isFinite(order)) return { error: "Invalid genre order" };
    fields.order = order;
  }

  if (partial && Object.keys(fields).length === 0) {
    return { error: "At least one field is required" };
  }

  return { fields };
};

const mergeGenreCounts = (genres, countRows) => {
  const counts = new Map(countRows.map((row) => [row._id, row.count]));
  return genres.map((g) => ({
    _id: g._id,
    name: g.name,
    slug: g.slug,
    order: g.order ?? 0,
    count: counts.get(g.slug) ?? 0,
  }));
};

const getGenres = async (req, res) => {
  try {
    const [genres, countRows] = await Promise.all([
      Genre.find().sort({ order: 1, name: 1 }).lean(),
      Book.aggregate([
        { $unwind: "$genres" },
        { $group: { _id: "$genres", count: { $sum: 1 } } },
      ]),
    ]);

    return res.status(200).json({
      status: "Success",
      data: mergeGenreCounts(genres, countRows),
    });
  } catch (err) {
    console.error("Error in genre controller, getGenres:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const createGenre = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { fields, error } = extractGenreFields(req.body);
    if (error) return res.status(400).json({ message: error });

    const genre = await Genre.create(fields);
    return res.status(201).json({
      status: "Success",
      message: "Genre created successfully",
      data: genre,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: "Genre name or slug already exists" });
    }
    console.error("Error in genre controller, createGenre:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updateGenre = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid genre ID" });
    }
    const { fields, error } = extractGenreFields(req.body, { partial: true });
    if (error) return res.status(400).json({ message: error });

    const existing = await Genre.findById(id).lean();
    if (!existing) {
      return res.status(404).json({ message: "Genre not found" });
    }

    const updated = await Genre.findByIdAndUpdate(id, fields, {
      new: true,
      runValidators: true,
    });

    // Keep Book.genres slugs aligned if an admin renames a genre slug.
    if (fields.slug && fields.slug !== existing.slug) {
      await Book.updateMany(
        { genres: existing.slug },
        { $set: { "genres.$[el]": fields.slug } },
        { arrayFilters: [{ el: existing.slug }] }
      );
    }

    return res.status(200).json({
      status: "Success",
      message: "Genre updated successfully",
      data: updated,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: "Genre name or slug already exists" });
    }
    console.error("Error in genre controller, updateGenre:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const deleteGenre = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid genre ID" });
    }

    const deleted = await Genre.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: "Genre not found" });
    }

    return res.status(200).json({
      status: "Success",
      message: "Genre deleted successfully",
    });
  } catch (err) {
    console.error("Error in genre controller, deleteGenre:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  getGenres,
  createGenre,
  updateGenre,
  deleteGenre,
  toSlug,
  extractGenreFields,
  mergeGenreCounts,
};
