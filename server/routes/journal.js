const { Router } = require("express");
const { authenticateToken } = require("../middlewares/userAuth");
const {
  getJournal,
  getJournalPostBySlug,
  getAllPostsAdmin,
  createPost,
  updatePost,
  deletePost,
} = require("../controllers/journal");

const journalRouter = Router();

// Admin routes (registered before /:slug so static paths aren't captured)
journalRouter.get("/admin/all", authenticateToken, getAllPostsAdmin);
journalRouter.post("/", authenticateToken, createPost);
journalRouter.put("/:id", authenticateToken, updatePost);
journalRouter.delete("/:id", authenticateToken, deletePost);

// Public routes
journalRouter.get("/", getJournal);
journalRouter.get("/:slug", getJournalPostBySlug);

module.exports = { journalRouter };
