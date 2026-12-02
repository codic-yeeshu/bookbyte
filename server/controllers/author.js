const mongoose = require("mongoose");
const Author = require("../models/author");
const Book = require("../models/book");
const { escapeRegex } = require("../utils/parse");
const { SLUG_PATTERN, toSlug } = require("../utils/slug");

const extractAuthorFields = (body = {}, { partial = false } = {}) => {
  const fields = {};
  const unset = {};

  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return { error: "Author name is required" };
    }
    fields.name = body.name.trim();
  } else if (!partial) {
    return { error: "Author name is required" };
  }

  if (body.slug !== undefined) {
    if (typeof body.slug !== "string") return { error: "Invalid author slug" };
    const slug = toSlug(body.slug);
    if (!SLUG_PATTERN.test(slug)) return { error: "Invalid author slug" };
    fields.slug = slug;
  } else if (!partial) {
    const slug = toSlug(fields.name);
    if (!SLUG_PATTERN.test(slug)) return { error: "Invalid author slug" };
    fields.slug = slug;
  }

  if (body.bio !== undefined) {
    if (body.bio === null) {
      fields.bio = "";
    } else if (typeof body.bio !== "string") {
      return { error: "Invalid bio" };
    } else {
      fields.bio = body.bio.trim();
    }
  }

  for (const key of ["born", "died"]) {
    if (body[key] !== undefined) {
      if (body[key] === null || body[key] === "") {
        unset[key] = 1;
      } else if (typeof body[key] === "number" && Number.isFinite(body[key])) {
        fields[key] = String(body[key]);
      } else if (typeof body[key] === "string") {
        const trimmed = body[key].trim();
        if (trimmed) fields[key] = trimmed;
        else unset[key] = 1;
      } else {
        return { error: `Invalid ${key}` };
      }
    }
  }

  if (body.portraitUrl !== undefined) {
    if (body.portraitUrl === null || body.portraitUrl === "") {
      unset.portraitUrl = 1;
    } else if (typeof body.portraitUrl !== "string") {
      return { error: "Invalid portraitUrl" };
    } else {
      const trimmed = body.portraitUrl.trim();
      if (trimmed) fields.portraitUrl = trimmed;
      else unset.portraitUrl = 1;
    }
  }

  if (partial && !Object.keys(fields).length && !Object.keys(unset).length) {
    return { error: "At least one field is required" };
  }

  return { fields, unset };
};

const listAuthors = async (req, res) => {
  try {
    const authors = await Author.find().sort({ name: 1 }).lean();
    return res.status(200).json({ status: "Success", data: authors });
  } catch (err) {
    console.error("Error in author controller, listAuthors:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getAuthorBySlug = async (req, res) => {
  try {
    const slug = toSlug(req.params.slug || "");
    if (!SLUG_PATTERN.test(slug)) {
      return res.status(400).json({ message: "Invalid author slug" });
    }

    const author = await Author.findOne({ slug }).lean();
    if (!author) {
      return res.status(404).json({ message: "Author not found" });
    }

    const books = await Book.find({
      $or: [
        { authorRef: author._id },
        { author: new RegExp(`^${escapeRegex(author.name)}$`, "i") },
      ],
    })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      status: "Success",
      data: { ...author, books },
    });
  } catch (err) {
    console.error("Error in author controller, getAuthorBySlug:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const createAuthor = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { fields, error } = extractAuthorFields(req.body);
    if (error) return res.status(400).json({ message: error });

    const created = await Author.create(fields);
    return res.status(201).json({
      status: "Success",
      message: "Author created successfully",
      data: created,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: "Author slug already exists" });
    }
    console.error("Error in author controller, createAuthor:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updateAuthor = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid author ID" });
    }

    const { fields, unset, error } = extractAuthorFields(req.body, { partial: true });
    if (error) return res.status(400).json({ message: error });

    const updateOp = {};
    if (Object.keys(fields).length) updateOp.$set = fields;
    if (Object.keys(unset).length) updateOp.$unset = unset;

    const updated = await Author.findByIdAndUpdate(id, updateOp, {
      new: true,
      runValidators: true,
    });
    if (!updated) {
      return res.status(404).json({ message: "Author not found" });
    }

    return res.status(200).json({
      status: "Success",
      message: "Author updated successfully",
      data: updated,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: "Author slug already exists" });
    }
    console.error("Error in author controller, updateAuthor:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const deleteAuthor = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid author ID" });
    }

    const deleted = await Author.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: "Author not found" });
    }

    await Book.updateMany({ authorRef: id }, { $unset: { authorRef: 1 } });

    return res.status(200).json({
      status: "Success",
      message: "Author deleted successfully",
    });
  } catch (err) {
    console.error("Error in author controller, deleteAuthor:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  listAuthors,
  getAuthorBySlug,
  createAuthor,
  updateAuthor,
  deleteAuthor,
  extractAuthorFields,
};
