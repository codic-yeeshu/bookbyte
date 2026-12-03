const mongoose = require("mongoose");
const Collection = require("../models/collection");
const Book = require("../models/book");
const { toSlug } = require("../utils/slug");
const { parsePositiveInt } = require("../utils/parse");

const DEFAULT_PAGE_LIMIT = 24;
const MAX_PAGE_LIMIT = 100;

const extractCollectionFields = (body = {}, { partial = false } = {}) => {
  const fields = {};

  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return { error: "title must be a non-empty string" };
    }
    fields.title = body.title.trim();
  } else if (!partial) {
    return { error: "title is required" };
  }

  if (body.slug !== undefined) {
    if (typeof body.slug !== "string" || !toSlug(body.slug)) {
      return { error: "slug must be a valid URL slug" };
    }
    fields.slug = toSlug(body.slug);
  } else if (!partial && fields.title) {
    const derived = toSlug(fields.title);
    if (!derived) return { error: "Could not derive a valid slug from title" };
    fields.slug = derived;
  }

  for (const key of ["description", "blurb"]) {
    if (body[key] !== undefined && body[key] !== null) {
      if (typeof body[key] !== "string") return { error: `${key} must be a string` };
      fields[key] = body[key].trim();
    }
  }

  if (body.curator !== undefined && body.curator !== null) {
    if (typeof body.curator === "string") {
      fields.curator = { name: body.curator.trim() };
    } else if (typeof body.curator === "object" && !Array.isArray(body.curator)) {
      const curator = {};
      if (body.curator.name !== undefined && body.curator.name !== null) {
        if (typeof body.curator.name !== "string") return { error: "curator.name must be a string" };
        curator.name = body.curator.name.trim();
      }
      if (body.curator.user !== undefined && body.curator.user !== null && body.curator.user !== "") {
        if (!mongoose.Types.ObjectId.isValid(body.curator.user)) {
          return { error: "Invalid curator.user ID" };
        }
        curator.user = body.curator.user;
      }
      fields.curator = curator;
    } else {
      return { error: "curator must be a string or object" };
    }
  }

  if (body.books !== undefined) {
    if (!Array.isArray(body.books)) return { error: "books must be an array of book IDs" };
    const seen = new Set();
    const books = [];
    for (const rawId of body.books) {
      if (!rawId || !mongoose.Types.ObjectId.isValid(rawId)) {
        return { error: "books contains an invalid book ID" };
      }
      const key = String(rawId);
      if (!seen.has(key)) {
        seen.add(key);
        books.push(rawId);
      }
    }
    fields.books = books;
  }

  for (const key of ["featuredFrom", "featuredTo"]) {
    if (body[key] !== undefined) {
      if (body[key] === null || body[key] === "") {
        fields[key] = null;
      } else {
        const d = new Date(body[key]);
        if (Number.isNaN(d.getTime())) return { error: `Invalid ${key}` };
        fields[key] = d;
      }
    }
  }

  if (fields.featuredFrom && fields.featuredTo && fields.featuredTo < fields.featuredFrom) {
    return { error: "featuredTo must be on or after featuredFrom" };
  }

  if (body.position !== undefined && body.position !== null && body.position !== "") {
    const num = Number(body.position);
    if (!Number.isFinite(num)) return { error: "position must be a number" };
    fields.position = num;
  }

  if (body.published !== undefined) {
    if (typeof body.published !== "boolean") return { error: "published must be a boolean" };
    fields.published = body.published;
  }

  if (partial && Object.keys(fields).length === 0) {
    return { error: "At least one field is required" };
  }

  return { fields };
};

const resolveCuratorName = (col) =>
  col?.curator?.name ||
  col?.curator?.user?.name ||
  col?.curator?.user?.username ||
  "Bookbyte Staff";

const isFeaturedNow = (col, now = new Date()) => {
  if (!col?.featuredFrom && !col?.featuredTo) return false;
  if (col.featuredFrom && now < new Date(col.featuredFrom)) return false;
  if (col.featuredTo && now > new Date(col.featuredTo)) return false;
  return true;
};

const validBooks = (books = []) => books.filter((b) => b && typeof b === "object" && b._id);

const formatCollectionsResponse = (collections = [], now = new Date()) => {
  const featuredDoc = collections.find((c) => isFeaturedNow(c, now)) || null;

  const featured = featuredDoc
    ? (() => {
        const populated = validBooks(featuredDoc.books);
        return {
          _id: featuredDoc._id,
          slug: featuredDoc.slug,
          title: featuredDoc.title,
          description: featuredDoc.description || "",
          blurb: featuredDoc.blurb || "",
          count: populated.length,
          curator: resolveCuratorName(featuredDoc),
          covers: populated.slice(0, 4),
          featuredFrom: featuredDoc.featuredFrom || null,
          featuredTo: featuredDoc.featuredTo || null,
        };
      })()
    : null;

  const data = collections
    .filter((c) => !featuredDoc || String(c._id) !== String(featuredDoc._id))
    .map((c) => {
      const populated = validBooks(c.books);
      return {
        _id: c._id,
        slug: c.slug,
        title: c.title,
        description: c.description || "",
        count: populated.length,
        curator: resolveCuratorName(c),
        spineBooks: populated.slice(0, 5),
        position: c.position ?? 0,
      };
    });

  return { featured, data };
};

const getCollections = async (req, res) => {
  try {
    const collections = await Collection.find({ published: true })
      .sort({ position: 1, createdAt: -1 })
      .populate("books")
      .populate("curator.user", "username name")
      .lean();

    const formatted = formatCollectionsResponse(collections);
    return res.status(200).json({
      status: "Success",
      ...formatted,
    });
  } catch (err) {
    console.error("Error in collection controller, getCollections:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getCollectionBySlug = async (req, res) => {
  try {
    const slug = toSlug(req.params.slug || "");
    if (!slug) return res.status(400).json({ message: "Invalid collection slug" });

    const page = parsePositiveInt(req.query.page, 1);
    const limit = parsePositiveInt(req.query.limit, DEFAULT_PAGE_LIMIT);
    if (page.invalid || limit.invalid) {
      return res.status(400).json({ message: "Invalid pagination parameters" });
    }
    const clampedLimit = Math.min(limit.value, MAX_PAGE_LIMIT);

    const col = await Collection.findOne({ slug, published: true })
      .populate("curator.user", "username name")
      .lean();
    if (!col) return res.status(404).json({ message: "Collection not found" });

    const allBookIds = (col.books || []).map(String);
    const total = allBookIds.length;
    const skip = (page.value - 1) * clampedLimit;
    const pageIds = allBookIds.slice(skip, skip + clampedLimit);

    const docs = pageIds.length ? await Book.find({ _id: { $in: pageIds } }).lean() : [];
    const byId = new Map(docs.map((b) => [String(b._id), b]));
    const orderedBooks = pageIds.map((id) => byId.get(id)).filter(Boolean);

    return res.status(200).json({
      status: "Success",
      data: {
        _id: col._id,
        slug: col.slug,
        title: col.title,
        description: col.description || "",
        blurb: col.blurb || "",
        curator: resolveCuratorName(col),
        count: total,
        featuredFrom: col.featuredFrom || null,
        featuredTo: col.featuredTo || null,
        books: orderedBooks,
      },
      page: page.value,
      limit: clampedLimit,
      total,
    });
  } catch (err) {
    console.error("Error in collection controller, getCollectionBySlug:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getAllCollectionsAdmin = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const collections = await Collection.find()
      .sort({ position: 1, createdAt: -1 })
      .populate("curator.user", "username name")
      .lean();

    return res.status(200).json({ status: "Success", data: collections });
  } catch (err) {
    console.error("Error in collection controller, getAllCollectionsAdmin:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const createCollection = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { fields, error } = extractCollectionFields(req.body);
    if (error) return res.status(400).json({ message: error });

    const created = await Collection.create(fields);
    return res.status(201).json({
      status: "Success",
      message: "Collection created.",
      data: created,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "A collection with that slug already exists" });
    }
    console.error("Error in collection controller, createCollection:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updateCollection = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid collection ID" });
    }
    const { fields, error } = extractCollectionFields(req.body, { partial: true });
    if (error) return res.status(400).json({ message: error });

    const existing = await Collection.findById(id);
    if (!existing) return res.status(404).json({ message: "Collection not found" });

    const nextFrom = fields.featuredFrom !== undefined ? fields.featuredFrom : existing.featuredFrom;
    const nextTo = fields.featuredTo !== undefined ? fields.featuredTo : existing.featuredTo;
    if (nextFrom && nextTo && new Date(nextTo) < new Date(nextFrom)) {
      return res.status(400).json({ message: "featuredTo must be on or after featuredFrom" });
    }

    Object.assign(existing, fields);
    await existing.save();

    return res.status(200).json({
      status: "Success",
      message: "Collection updated.",
      data: existing,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "A collection with that slug already exists" });
    }
    console.error("Error in collection controller, updateCollection:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const deleteCollection = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid collection ID" });
    }
    const deleted = await Collection.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ message: "Collection not found" });

    return res.status(200).json({ status: "Success", message: "Collection deleted." });
  } catch (err) {
    console.error("Error in collection controller, deleteCollection:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  getCollections,
  getCollectionBySlug,
  getAllCollectionsAdmin,
  createCollection,
  updateCollection,
  deleteCollection,
  extractCollectionFields,
  resolveCuratorName,
  isFeaturedNow,
  formatCollectionsResponse,
};
