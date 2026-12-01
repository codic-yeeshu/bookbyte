const { Router } = require("express");
const { authenticateToken } = require("../middlewares/userAuth");
const {
  getGenres,
  createGenre,
  updateGenre,
  deleteGenre,
} = require("../controllers/genre");

const genreRouter = Router();

genreRouter.get("/", getGenres);
genreRouter.post("/", authenticateToken, createGenre);
genreRouter.put("/:id", authenticateToken, updateGenre);
genreRouter.delete("/:id", authenticateToken, deleteGenre);

module.exports = { genreRouter };
