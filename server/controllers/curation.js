const mongoose = require("mongoose");
const Pick = require("../models/pick");
const CurationList = require("../models/curationList");
const Book = require("../models/book");

const PICK_TYPES = new Set(["editors-pick", "staff-pick", "new-notable"]);

const parseNumber = (raw) => {
  if (raw === null || raw === "" || typeof raw === "boolean") return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
};

const parseDate = (raw) => {
  if (raw === null || raw === "") return { clear: true };
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? { invalid: true } : { value: date };
};

const activeWindowFilter = (now = new Date()) => ({
  $and: [
    { $or: [{ activeFrom: { $exists: false } }, { activeFrom: null }, { activeFrom: { $lte: now } }] },
    { $or: [{ activeTo: { $exists: false } }, { activeTo: null }, { activeTo: { $gte: now } }] },
  ],
});

const extractPickFields = (body = {}, { partial = false } = {}) => {
  const fields = {};
  const unset = {};

  if (body.type !== undefined) {
    if (typeof body.type !== "string" || !PICK_TYPES.has(body.type.trim())) {
      return { error: "Invalid pick type" };
    }
    fields.type = body.type.trim();
  } else if (!partial) {
    return { error: "Pick type is required" };
  }

  if (body.book !== undefined) {
    if (typeof body.book !== "string" || !mongoose.Types.ObjectId.isValid(body.book)) {
      return { error: "Invalid book ID" };
    }
    fields.book = body.book;
  } else if (!partial) {
    return { error: "Book ID is required" };
  }

  if (body.staff !== undefined) {
    if (body.staff === null) {
      unset.staff = 1;
    } else if (typeof body.staff !== "object" || Array.isArray(body.staff)) {
      return { error: "Invalid staff object" };
    } else {
      const staff = {};
      if (body.staff.name !== undefined) {
        if (typeof body.staff.name !== "string") return { error: "Invalid staff name" };
        staff.name = body.staff.name.trim();
      }
      if (body.staff.desk !== undefined) {
        if (typeof body.staff.desk !== "string") return { error: "Invalid staff desk" };
        staff.desk = body.staff.desk.trim();
      }
      if (partial) {
        if (staff.name !== undefined) fields["staff.name"] = staff.name;
        if (staff.desk !== undefined) fields["staff.desk"] = staff.desk;
      } else {
        fields.staff = staff;
      }
    }
  }

  for (const key of ["quote", "shortQuote", "notes", "label", "subtitle"]) {
    if (body[key] !== undefined) {
      if (body[key] === null) {
        unset[key] = 1;
      } else if (typeof body[key] !== "string") {
        return { error: `Invalid ${key}` };
      } else {
        fields[key] = body[key].trim();
      }
    }
  }

  if (body.position !== undefined) {
    const pos = parseNumber(body.position);
    if (pos === null) return { error: "Invalid position" };
    fields.position = pos;
  }

  for (const key of ["activeFrom", "activeTo"]) {
    if (body[key] !== undefined) {
      const parsed = parseDate(body[key]);
      if (parsed.invalid) return { error: `Invalid ${key}` };
      if (parsed.clear) unset[key] = 1;
      else fields[key] = parsed.value;
    }
  }

  if (fields.activeFrom && fields.activeTo && fields.activeFrom > fields.activeTo) {
    return { error: "activeFrom cannot be after activeTo" };
  }

  if (partial && !Object.keys(fields).length && !Object.keys(unset).length) {
    return { error: "At least one field is required" };
  }

  return { fields, unset };
};

const extractListFields = (body = {}, { partial = false } = {}) => {
  const fields = {};

  if (body.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return { error: "List title is required" };
    }
    fields.title = body.title.trim();
  } else if (!partial) {
    return { error: "List title is required" };
  }

  if (body.number !== undefined) {
    const num = parseNumber(body.number);
    if (num === null || !Number.isInteger(num) || num < 1) {
      return { error: "Invalid list number" };
    }
    fields.number = num;
  } else if (!partial) {
    return { error: "List number is required" };
  }

  if (body.activeFrom !== undefined) {
    const parsed = parseDate(body.activeFrom);
    if (parsed.invalid || parsed.clear) return { error: "Invalid activeFrom" };
    fields.activeFrom = parsed.value;
  }

  if (partial && !Object.keys(fields).length) {
    return { error: "At least one field is required" };
  }

  return { fields };
};

const assembleLanding = (listDoc, editorsPicks, staffPicks) => {
  const validEditors = editorsPicks.filter((p) => p?.book);
  const validStaff = staffPicks.find((p) => p?.book);

  const list = listDoc
    ? { _id: listDoc._id, title: listDoc.title, number: listDoc.number }
    : null;

  const editorsPick = validEditors.length
    ? {
        featured: validEditors[0].book,
        flanking: validEditors.slice(1, 3).map((p) => p.book),
      }
    : null;

  const staffPick = validStaff
    ? {
        _id: validStaff._id,
        book: validStaff.book,
        staff: validStaff.staff || {},
        quote: validStaff.quote || "",
        shortQuote: validStaff.shortQuote || validStaff.quote || "",
        notes: validStaff.notes || "",
      }
    : null;

  return { list, editorsPick, staffPick };
};

const getLanding = async (req, res) => {
  try {
    const now = new Date();
    const active = activeWindowFilter(now);

    const [listDoc, editorsPicks, staffPicks] = await Promise.all([
      CurationList.findOne({
        $or: [{ activeFrom: { $exists: false } }, { activeFrom: null }, { activeFrom: { $lte: now } }],
      })
        .sort({ activeFrom: -1, number: -1 })
        .lean(),
      Pick.find({ type: "editors-pick", ...active })
        .sort({ position: 1, createdAt: -1 })
        .limit(5)
        .populate("book")
        .lean(),
      Pick.find({ type: "staff-pick", ...active })
        .sort({ position: 1, createdAt: -1 })
        .limit(3)
        .populate("book")
        .lean(),
    ]);

    return res.status(200).json({
      status: "Success",
      data: assembleLanding(listDoc, editorsPicks, staffPicks),
    });
  } catch (err) {
    console.error("Error in curation controller, getLanding:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const listPicks = async (req, res) => {
  try {
    const filter = {};
    if (req.query.type !== undefined && req.query.type !== "") {
      const type = String(req.query.type).trim();
      if (!PICK_TYPES.has(type)) {
        return res.status(400).json({ message: "Invalid pick type" });
      }
      filter.type = type;
    }
    if (req.query.active === "true") {
      Object.assign(filter, activeWindowFilter(new Date()));
    }

    const picks = await Pick.find(filter)
      .sort({ type: 1, position: 1, createdAt: -1 })
      .populate("book")
      .lean();

    return res.status(200).json({
      status: "Success",
      data: picks.filter((p) => p.book),
    });
  } catch (err) {
    console.error("Error in curation controller, listPicks:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const createPick = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { fields, error } = extractPickFields(req.body);
    if (error) return res.status(400).json({ message: error });

    const bookExists = await Book.exists({ _id: fields.book });
    if (!bookExists) {
      return res.status(404).json({ message: "Book not found" });
    }

    const created = await Pick.create(fields);
    const populated = await Pick.findById(created._id).populate("book");
    return res.status(201).json({
      status: "Success",
      message: "Pick created successfully",
      data: populated,
    });
  } catch (err) {
    console.error("Error in curation controller, createPick:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updatePick = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid pick ID" });
    }

    const { fields, unset, error } = extractPickFields(req.body, { partial: true });
    if (error) return res.status(400).json({ message: error });

    const existing = await Pick.findById(id).lean();
    if (!existing) {
      return res.status(404).json({ message: "Pick not found" });
    }

    const effectiveFrom = unset.activeFrom ? null : (fields.activeFrom ?? existing.activeFrom);
    const effectiveTo = unset.activeTo ? null : (fields.activeTo ?? existing.activeTo);
    if (effectiveFrom && effectiveTo && effectiveFrom > effectiveTo) {
      return res.status(400).json({ message: "activeFrom cannot be after activeTo" });
    }

    if (fields.book) {
      const bookExists = await Book.exists({ _id: fields.book });
      if (!bookExists) {
        return res.status(404).json({ message: "Book not found" });
      }
    }

    const updateOp = {};
    if (Object.keys(fields).length) updateOp.$set = fields;
    if (Object.keys(unset).length) updateOp.$unset = unset;

    const updated = await Pick.findByIdAndUpdate(id, updateOp, {
      new: true,
      runValidators: true,
    }).populate("book");

    return res.status(200).json({
      status: "Success",
      message: "Pick updated successfully",
      data: updated,
    });
  } catch (err) {
    console.error("Error in curation controller, updatePick:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const deletePick = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid pick ID" });
    }

    const deleted = await Pick.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: "Pick not found" });
    }

    return res.status(200).json({
      status: "Success",
      message: "Pick deleted successfully",
    });
  } catch (err) {
    console.error("Error in curation controller, deletePick:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const listCurationLists = async (req, res) => {
  try {
    const lists = await CurationList.find().sort({ activeFrom: -1, number: -1 }).lean();
    return res.status(200).json({ status: "Success", data: lists });
  } catch (err) {
    console.error("Error in curation controller, listCurationLists:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const createCurationList = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { fields, error } = extractListFields(req.body);
    if (error) return res.status(400).json({ message: error });

    const created = await CurationList.create(fields);
    return res.status(201).json({
      status: "Success",
      message: "List created successfully",
      data: created,
    });
  } catch (err) {
    console.error("Error in curation controller, createCurationList:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updateCurationList = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid list ID" });
    }
    const { fields, error } = extractListFields(req.body, { partial: true });
    if (error) return res.status(400).json({ message: error });

    const updated = await CurationList.findByIdAndUpdate(id, fields, {
      new: true,
      runValidators: true,
    });
    if (!updated) {
      return res.status(404).json({ message: "List not found" });
    }
    return res.status(200).json({
      status: "Success",
      message: "List updated successfully",
      data: updated,
    });
  } catch (err) {
    console.error("Error in curation controller, updateCurationList:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const deleteCurationList = async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Admin access required" });
    }
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid list ID" });
    }
    const deleted = await CurationList.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: "List not found" });
    }
    return res.status(200).json({
      status: "Success",
      message: "List deleted successfully",
    });
  } catch (err) {
    console.error("Error in curation controller, deleteCurationList:", err);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = {
  getLanding,
  listPicks,
  createPick,
  updatePick,
  deletePick,
  listCurationLists,
  createCurationList,
  updateCurationList,
  deleteCurationList,
  extractPickFields,
  extractListFields,
  assembleLanding,
};
