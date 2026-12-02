const { Router } = require("express");
const { authenticateToken } = require("../middlewares/userAuth");
const {
  listAuthors,
  getAuthorBySlug,
  createAuthor,
  updateAuthor,
  deleteAuthor,
} = require("../controllers/author");

const authorRouter = Router();

authorRouter.get("/", listAuthors);
authorRouter.get("/:slug", getAuthorBySlug);
authorRouter.post("/", authenticateToken, createAuthor);
authorRouter.put("/:id", authenticateToken, updateAuthor);
authorRouter.delete("/:id", authenticateToken, deleteAuthor);

module.exports = { authorRouter };
