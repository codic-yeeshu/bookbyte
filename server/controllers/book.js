const mongoose = require("mongoose");
const Book = require("../models/book");
const Author = require("../models/author");
const { escapeRegex, parsePositiveInt } = require("../utils/parse");
const { toSlug } = require("../utils/slug");

const FORMATS = new Set(["paperback", "hardcover", "ebook", "audiobook"]);
const DEFAULT_LIMIT = 24;
const MAX_LIMIT = 100;

const parseOptionalNumber = (raw) => {
  if (raw === undefined || raw === null || raw === "") return { present: false };
  const value = Number(raw);
  return Number.isFinite(value) ? { present: true, value } : { present: true, invalid: true };
};

const normalizeStringList = (raw, { lowercase = false } = {}) => {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const item of raw) {
    if (typeof item !== "string") return null;
    const cleaned = lowercase ? item.trim().toLowerCase() : item.trim();
    if (cleaned) out.push(cleaned);
  }
  return out;
};

const extractBookFields = (body = {}) => {
  const { url, title, author, price, desc, language } = body;
  const parsedPrice = parseOptionalNumber(price);
  if (!url || !title || !author || !desc || !language || !parsedPrice.present) {
    return { error: "All fields are required" };
  }
  if (parsedPrice.invalid || parsedPrice.value < 0) {
    return { error: "Invalid price" };
  }

  const fields = { url, title, author, price: parsedPrice.value, desc, language };

  for (const key of ["subtitle", "publisher", "dimensions"]) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== "string") return { error: `Invalid ${key}` };
      fields[key] = body[key].trim();
    }
  }

  // Omit empty ISBN strings so sparse unique indexes do not collide on "".
  for (const key of ["isbn", "isbn13"]) {
    if (body[key] !== undefined && body[key] !== null && body[key] !== "") {
      if (typeof body[key] !== "string") return { error: `Invalid ${key}` };
      const trimmed = body[key].trim();
      if (trimmed) fields[key] = trimmed;
    }
  }

  if (body.genres !== undefined) {
    const genres = normalizeStringList(body.genres, { lowercase: true });
    if (!genres) return { error: "Invalid genres" };
    fields.genres = genres;
  }

  if (body.tags !== undefined) {
    const tags = normalizeStringList(body.tags);
    if (!tags) return { error: "Invalid tags" };
    fields.tags = tags;
  }

  if (body.format !== undefined && body.format !== "") {
    if (typeof body.format !== "string") return { error: "Invalid format" };
    const format = body.format.trim().toLowerCase();
    if (!FORMATS.has(format)) return { error: "Invalid format" };
    fields.format = format;
  }

  if (body.editions !== undefined) {
    if (!Array.isArray(body.editions)) return { error: "Invalid editions" };
    const editions = [];
    for (const ed of body.editions) {
      const edPrice = parseOptionalNumber(ed?.price);
      if (
        !ed ||
        typeof ed.format !== "string" ||
        !ed.format.trim() ||
        !edPrice.present ||
        edPrice.invalid ||
        edPrice.value < 0
      ) {
        return { error: "Invalid editions" };
      }
      const entry = { format: ed.format.trim(), price: edPrice.value };
      if (ed.note !== undefined) {
        if (typeof ed.note !== "string") return { error: "Invalid editions" };
        entry.note = ed.note.trim();
      }
      editions.push(entry);
    }
    fields.editions = editions;
  }

  for (const key of ["mrp", "stock"]) {
    const num = parseOptionalNumber(body[key]);
    if (num.present) {
      if (num.invalid || num.value < 0) return { error: `Invalid ${key}` };
      fields[key] = num.value;
    }
  }

  const pages = parseOptionalNumber(body.pages);
  if (pages.present) {
    if (pages.invalid || !Number.isInteger(pages.value) || pages.value < 1) {
      return { error: "Invalid pages" };
    }
    fields.pages = pages.value;
  }

  for (const key of ["publishedYear", "editionYear"]) {
    const year = parseOptionalNumber(body[key]);
    if (year.present) {
      if (year.invalid || !Number.isInteger(year.value)) {
        return { error: `Invalid ${key}` };
      }
      fields[key] = year.value;
    }
  }

  if (body.releaseDate !== undefined && body.releaseDate !== null && body.releaseDate !== "") {
    const parsedDate = new Date(body.releaseDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return { error: "Invalid releaseDate" };
    }
    fields.releaseDate = parsedDate;
  }

  if (body.authorRef !== undefined && body.authorRef !== null && body.authorRef !== "") {
    if (typeof body.authorRef !== "string" || !mongoose.Types.ObjectId.isValid(body.authorRef)) {
      return { error: "Invalid authorRef" };
    }
    fields.authorRef = body.authorRef;
  }

  return { fields };
};

const buildBookQuery = (query = {}) => {
  const filter = {};

  const q = typeof query.q === "string" ? query.q.trim() : "";
  if (q) filter.$text = { $search: q };

  if (query.genre !== undefined) {
    const rawGenres = Array.isArray(query.genre) ? query.genre : [query.genre];
    const genres = rawGenres
      .flatMap((g) => (typeof g === "string" ? g.split(",") : []))
      .map((g) => g.trim().toLowerCase())
      .filter(Boolean);
    if (genres.length) filter.genres = { $in: genres };
  }

  const format = typeof query.format === "string" ? query.format.trim().toLowerCase() : "";
  if (format) {
    if (format === "print") {
      filter.$or = [
        { format: { $in: ["paperback", "hardcover"] } },
        { "editions.format": /^(paperback|hardcover)$/i },
      ];
    } else if (FORMATS.has(format)) {
      filter.$or = [
        { format },
        { "editions.format": new RegExp(`^${format}$`, "i") },
      ];
    } else {
      return { error: "Invalid format" };
    }
  }

  const language = typeof query.language === "string" ? query.language.trim() : "";
  if (language) {
    filter.language = new RegExp(`^${escapeRegex(language)}$`, "i");
  }

  const minPrice = parseOptionalNumber(query.minPrice);
  const maxPrice = parseOptionalNumber(query.maxPrice);
  if (
    (minPrice.present && (minPrice.invalid || minPrice.value < 0)) ||
    (maxPrice.present && (maxPrice.invalid || maxPrice.value < 0))
  ) {
    return { error: "Invalid price range" };
  }
  if (minPrice.present && maxPrice.present && minPrice.value > maxPrice.value) {
    return { error: "minPrice cannot exceed maxPrice" };
  }
  if (minPrice.present || maxPrice.present) {
    filter.price = {};
    if (minPrice.present) filter.price.$gte = minPrice.value;
    if (maxPrice.present) filter.price.$lte = maxPrice.value;
  }

  const minRating = parseOptionalNumber(query.minRating);
  if (minRating.present) {
    if (minRating.invalid || minRating.value < 0 || minRating.value > 5) {
      return { error: "Invalid minRating" };
    }
    filter.ratingAverage = { $gte: minRating.value };
  }

  if (query.inStock === "true" || query.inStock === true) {
    filter.stock = { $gt: 0 };
  }

  const rawSort = typeof query.sort === "string" ? query.sort.trim().toLowerCase() : "";
  const sortKey = rawSort || (q ? "relevance" : "new");
  let sort;
  let projection;
  if (sortKey === "new") {
    sort = { createdAt: -1 };
  } else if (sortKey === "price-asc") {
    sort = { price: 1, _id: 1 };
  } else if (sortKey === "price-desc") {
    sort = { price: -1, _id: 1 };
  } else if (sortKey === "rating") {
    sort = { ratingAverage: -1, ratingCount: -1, createdAt: -1 };
  } else if (sortKey === "relevance") {
    if (q) {
      projection = { score: { $meta: "textScore" } };
      sort = { score: { $meta: "textScore" }, createdAt: -1 };
    } else {
      sort = { createdAt: -1 };
    }
  } else {
    return { error: "Invalid sort option" };
  }

  const page = parsePositiveInt(query.page, 1);
  const limit = parsePositiveInt(query.limit, DEFAULT_LIMIT);
  if (page.invalid || limit.invalid) {
    return { error: "Invalid pagination parameters" };
  }

  return {
    filter,
    sort,
    projection,
    page: page.value,
    limit: Math.min(limit.value, MAX_LIMIT),
  };
};

const addBook = async (req, res) => {
  try {
    if (req.user.role !== "admin")
      return res
        .status(400)
        .json({ message: "You do not have access to add book" });
    const { fields, error } = extractBookFields(req.body);
    if (error) return res.status(400).json({ message: error });
    if (fields.authorRef && !(await Author.exists({ _id: fields.authorRef }))) {
      return res.status(404).json({ message: "Author not found" });
    }

    const book = new Book(fields);
    await book.save();

    res
      .status(200)
      .json({ bookId: book._id, message: "Book created Successfully..." });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: "A book with that ISBN already exists" });
    }
    res.status(500).json({ message: "Internal Server error" });
  }
};

const updateBook = async (req, res) => {
  try {
    if (req.user.role !== "admin")
      return res
        .status(400)
        .json({ message: "You do not have access to update book" });
    const bookId = req.headers["bookid"];
    if (!mongoose.Types.ObjectId.isValid(bookId))
      return res.status(400).json({ message: "Invalid book ID" });
    const { fields, error } = extractBookFields(req.body);
    if (error) return res.status(400).json({ message: error });
    if (fields.authorRef && !(await Author.exists({ _id: fields.authorRef }))) {
      return res.status(404).json({ message: "Author not found" });
    }

    const updateOp =
      req.body.authorRef === null || req.body.authorRef === ""
        ? { $set: fields, $unset: { authorRef: 1 } }
        : fields;

    const updatedBook = await Book.findByIdAndUpdate(bookId, updateOp, {
      new: true,
      runValidators: true,
    });

    if (!updatedBook) {
      return res.status(404).json({ message: "Book not found" });
    }

    res.status(200).json({
      message: "Book updated successfully",
      data: updatedBook,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: "A book with that ISBN already exists" });
    }
    res.status(500).json({ message: "An error occured" });
  }
};

const deleteBook = async (req, res) => {
  try {
    if (req.user.role !== "admin")
      return res
        .status(400)
        .json({ message: "You do not have access to delete book" });
    const bookId = req.headers["bookid"];
    if (!mongoose.Types.ObjectId.isValid(bookId))
      return res.status(400).json({ message: "Invalid book ID" });
    const deletedBook = await Book.findByIdAndDelete(bookId);
    if (!deletedBook) {
      return res.status(404).json({ message: "Book not found" });
    }

    res.status(200).json({ message: "Book deleted Successfully..." });
  } catch (error) {
    res.status(500).json({ message: "An error occured" });
  }
};

const getAllBooks = async (req, res) => {
  try {
    const parsed = buildBookQuery(req.query);
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    const { filter, sort, projection, page, limit } = parsed;
    const skip = (page - 1) * limit;

    const [books, total] = await Promise.all([
      Book.find(filter, projection).sort(sort).skip(skip).limit(limit),
      Book.countDocuments(filter),
    ]);

    res.json({ status: "Success", data: books, page, limit, total });
  } catch (error) {
    res.status(500).json({ message: "An error occurred" });
  }
};

const getRecentBooks = async (req, res) => {
  try {
    const books = await Book.find().sort({ createdAt: -1 }).limit(4);

    res.json({ status: "Success", data: books });
  } catch (error) {
    res.status(500).json({ message: "An error occurred" });
  }
};

const getRandomBooks = async (req, res) => {
  try {
    const books = await Book.aggregate([{ $sample: { size: 4 } }]);
    res.json({ status: "Success", data: books });
  } catch (error) {
    res.status(500).json({ message: "An error occurred fetching random books" });
  }
};

const getBookById = async (req, res) => {
  try {
    const { bookid } = req.params;
    if (!mongoose.Types.ObjectId.isValid(bookid))
      return res.status(400).json({ message: "Invalid book ID" });
    const book = await Book.findById(bookid).populate("authorRef").lean();
    if (!book) return res.status(404).json({ message: "Book not found." });

    if (!book.authorRef && book.author) {
      const slug = toSlug(book.author);
      if (slug) book.authorRef = await Author.findOne({ slug }).lean();
    }

    res.json({ status: "Success", data: book });
  } catch (error) {
    res.status(500).json({ message: "An error occurred" });
  }
};

module.exports = {
  addBook,
  updateBook,
  deleteBook,
  getAllBooks,
  getRecentBooks,
  getRandomBooks,
  getBookById,
  buildBookQuery,
  extractBookFields,
};
