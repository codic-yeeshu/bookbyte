const bookRouter = require("express").Router();
const {
  addBook,
  updateBook,
  deleteBook,
  getAllBooks,
  getRecentBooks,
  getRandomBooks,
  getBookById,
} = require("../controllers/book");
const { authenticateToken } = require("../middlewares/userAuth");
const { getBookReviews, createReview } = require("../controllers/review");
const { getAlsoShelved } = require("../controllers/recommendations");

// add book --admin
bookRouter.post("/add-book", authenticateToken, addBook);

// update book --admin
bookRouter.put("/update-book", authenticateToken, updateBook);

// delete book --admin
bookRouter.delete("/delete-book", authenticateToken, deleteBook);

// get all books
bookRouter.get("/get-all-books", getAllBooks);

// get recently added books limit to 4
bookRouter.get("/get-recent-books", getRecentBooks);

// get 4 random books
bookRouter.get("/get-random-books", getRandomBooks);

// get book by id
bookRouter.get("/get-book-by-id/:bookid", getBookById);

// book reviews
bookRouter.get("/:id/reviews", getBookReviews);
bookRouter.post("/:id/reviews", authenticateToken, createReview);

// recommendations
bookRouter.get("/:id/also-shelved", getAlsoShelved);

module.exports = { bookRouter };
