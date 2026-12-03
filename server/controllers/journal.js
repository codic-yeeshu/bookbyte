const mongoose = require("mongoose");
const Post = require("../models/post");
const { toSlug } = require("../utils/slug");
const { parsePositiveInt } = require("../utils/parse");
const {
  POST_KINDS,
  POST_STATUSES,
  DEFAULT_PAGE_LIMIT,
  MAX_PAGE_LIMIT,
  WORDS_PER_MINUTE,
  HTTP_URL_RE,
} = require("../constants/journal");

const computeReadMinutes = (body = "") => {
  if (typeof body !== "string" || !body.trim()) return 1;
  const plain = body
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#*_`>~]/g, " ")
    .replace(/(^|\s)-+(?=\s|$)/g, " ");
  const words = plain.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
};

const extractPostFields = (body = {}, { partial = false } = {}) => {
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

  if (body.kind !== undefined) {
    if (typeof body.kind !== "string" || !POST_KINDS.has(body.kind)) {
      return { error: "kind must be one of: essay, interview, reading-list, shop-notes" };
    }
    fields.kind = body.kind;
  } else if (!partial) {
    return { error: "kind is required" };
  }

  if (body.dek !== undefined && body.dek !== null) {
    if (typeof body.dek !== "string") return { error: "dek must be a string" };
    fields.dek = body.dek.trim();
  }

  if (body.body !== undefined && body.body !== null) {
    if (typeof body.body !== "string") return { error: "body must be a string" };
    fields.body = body.body.trim();
    fields.readMinutes = computeReadMinutes(fields.body);
  } else if (!partial) {
    fields.body = "";
    fields.readMinutes = 1;
  }

  if (body.heroImageUrl !== undefined) {
    if (body.heroImageUrl === null || body.heroImageUrl === "") {
      fields.heroImageUrl = "";
    } else if (typeof body.heroImageUrl !== "string" || !HTTP_URL_RE.test(body.heroImageUrl.trim())) {
      return { error: "heroImageUrl must be a valid http(s) URL" };
    } else {
      fields.heroImageUrl = body.heroImageUrl.trim();
    }
  }

  if (body.author !== undefined && body.author !== null) {
    if (typeof body.author === "string") {
      fields.author = { name: body.author.trim() };
    } else if (typeof body.author === "object" && !Array.isArray(body.author)) {
      const author = {};
      if (body.author.name !== undefined && body.author.name !== null) {
        if (typeof body.author.name !== "string") return { error: "author.name must be a string" };
        author.name = body.author.name.trim();
      }
      if (body.author.user !== undefined && body.author.user !== null && body.author.user !== "") {
        if (!mongoose.Types.ObjectId.isValid(body.author.user)) {
          return { error: "Invalid author.user ID" };
        }
        author.user = body.author.user;
      }
      fields.author = author;
    } else {
      return { error: "author must be a string or object" };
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

  if (body.featured !== undefined) {
    if (typeof body.featured !== "boolean") return { error: "featured must be a boolean" };
    fields.featured = body.featured;
  }

  if (body.status !== undefined) {
    if (typeof body.status !== "string" || !POST_STATUSES.has(body.status)) {
      return { error: "status must be draft or published" };
    }
    fields.status = body.status;
  }

  if (body.publishedAt !== undefined) {
    if (body.publishedAt === null || body.publishedAt === "") {
      fields.publishedAt = null;
    } else {
      const d = new Date(body.publishedAt);
      if (Number.isNaN(d.getTime())) return { error: "Invalid publishedAt" };
      fields.publishedAt = d;
    }
  }

  if (partial && Object.keys(fields).length === 0) {
    return { error: "At least one field is required" };
  }

  return { fields };
};

const resolveAuthorName = (post) =>
  post?.author?.name ||
  post?.author?.user?.name ||
  post?.author?.user?.username ||
  "The Bookbyte team";

const validBooks = (books = []) => books.filter((b) => b && typeof b === "object" && b._id);

const formatPostSummary = (post) => ({
  _id: post._id,
  slug: post.slug,
  title: post.title,
  kind: post.kind,
  dek: post.dek || "",
  readMinutes: post.readMinutes || 1,
  heroImageUrl: post.heroImageUrl || "",
  author: resolveAuthorName(post),
  featured: Boolean(post.featured),
  publishedAt: post.publishedAt || post.createdAt || null,
});

const formatPostDetail = (post) => ({
  ...formatPostSummary(post),
  body: post.body || "",
  books: validBooks(post.books),
});

const getJournal = async (req, res) => {
  try {
    const rawKind = typeof req.query.kind === "string" ? req.query.kind.trim() : "";
    const kind = rawKind && rawKind !== "all" ? rawKind : "";
    if (kind && !POST_KINDS.has(kind)) {
      return res.status(400).json({ message: "Invalid kind filter" });
    }

    const page = parsePositiveInt(req.query.page, 1);
    const limit = parsePositiveInt(req.query.limit, DEFAULT_PAGE_LIMIT);
    if (page.invalid || limit.invalid) {
      return res.status(400).json({ message: "Invalid pagination parameters" });
    }
    const clampedLimit = Math.min(limit.value, MAX_PAGE_LIMIT);

    const baseFilter = { status: "published" };
    if (kind) baseFilter.kind = kind;

    const featuredDoc = await Post.findOne({ ...baseFilter, featured: true })
      .sort({ publishedAt: -1, createdAt: -1 })
      .select("-body")
      .populate("author.user", "username name")
      .lean();

    const listFilter = featuredDoc ? { ...baseFilter, _id: { $ne: featuredDoc._id } } : baseFilter;
    const skip = (page.value - 1) * clampedLimit;

    const [posts, total] = await Promise.all([
      Post.find(listFilter)
        .sort({ publishedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(clampedLimit)
        .select("-body")
        .populate("author.user", "username name")
        .lean(),
      Post.countDocuments(listFilter),
    ]);

    return res.status(200).json({
      status: "Success",
      featured: featuredDoc ? formatPostSummary(featuredDoc) : null,
      data: posts.map(formatPostSummary),
      page: page.value,
      limit: clampedLimit,
      total,
    });
  } catch (err) {
    console.error("Error in journal controller, getJournal:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getJournalPostBySlug = async (req, res) => {
  try {
    const slug = toSlug(req.params.slug || "");
    if (!slug) return res.status(400).json({ message: "Invalid post slug" });

    const post = await Post.findOne({ slug, status: "published" })
      .populate("author.user", "username name")
      .populate("books")
      .lean();

    if (!post) return res.status(404).json({ message: "Post not found" });

    return res.status(200).json({
      status: "Success",
      data: formatPostDetail(post),
    });
  } catch (err) {
    console.error("Error in journal controller, getJournalPostBySlug:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getAllPostsAdmin = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }

    const filter = {};
    if (req.query.status) {
      if (!POST_STATUSES.has(req.query.status)) {
        return res.status(400).json({ message: "Invalid status filter" });
      }
      filter.status = req.query.status;
    }
    if (req.query.kind) {
      if (!POST_KINDS.has(req.query.kind)) {
        return res.status(400).json({ message: "Invalid kind filter" });
      }
      filter.kind = req.query.kind;
    }

    const posts = await Post.find(filter)
      .sort({ updatedAt: -1 })
      .populate("author.user", "username name")
      .lean();

    return res.status(200).json({ status: "Success", data: posts });
  } catch (err) {
    console.error("Error in journal controller, getAllPostsAdmin:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const createPost = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { fields, error } = extractPostFields(req.body);
    if (error) return res.status(400).json({ message: error });

    if (fields.status === "published" && !fields.publishedAt) {
      fields.publishedAt = new Date();
    }

    const created = await Post.create(fields);
    return res.status(201).json({
      status: "Success",
      message: "Post created.",
      data: created,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "A post with that slug already exists" });
    }
    console.error("Error in journal controller, createPost:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updatePost = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid post ID" });
    }
    const { fields, error } = extractPostFields(req.body, { partial: true });
    if (error) return res.status(400).json({ message: error });

    const existing = await Post.findById(id);
    if (!existing) return res.status(404).json({ message: "Post not found" });

    if (fields.status === "published" && fields.publishedAt === undefined && !existing.publishedAt) {
      fields.publishedAt = new Date();
    }

    Object.assign(existing, fields);
    await existing.save();

    return res.status(200).json({
      status: "Success",
      message: "Post updated.",
      data: existing,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "A post with that slug already exists" });
    }
    console.error("Error in journal controller, updatePost:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const deletePost = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid post ID" });
    }
    const deleted = await Post.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ message: "Post not found" });

    return res.status(200).json({ status: "Success", message: "Post deleted." });
  } catch (err) {
    console.error("Error in journal controller, deletePost:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  getJournal,
  getJournalPostBySlug,
  getAllPostsAdmin,
  createPost,
  updatePost,
  deletePost,
  computeReadMinutes,
  extractPostFields,
  resolveAuthorName,
  formatPostSummary,
  formatPostDetail,
};
