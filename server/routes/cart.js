const { Router } = require("express");
const { authenticateToken } = require("../middlewares/userAuth");
const {
  getCart,
  addToCart,
  updateCartLine,
  deleteCartLine,
  selectAllCart,
  addBookToCart,
  removeBookFromCart,
  getCartBooks,
} = require("../controllers/cart");

const cartRouter = Router();

cartRouter.use(authenticateToken);

// Cart lines API (#14)
cartRouter.get("/", getCart);
cartRouter.put("/add", addToCart);
cartRouter.patch("/line/:lineId", updateCartLine);
cartRouter.delete("/line/:lineId", deleteCartLine);
cartRouter.patch("/select-all", selectAllCart);

// Legacy endpoints
cartRouter.put("/add-book-to-cart", addBookToCart);
cartRouter.put("/remove-book-from-cart", removeBookFromCart);
cartRouter.get("/get-user-cart", getCartBooks);

module.exports = { cartRouter };
