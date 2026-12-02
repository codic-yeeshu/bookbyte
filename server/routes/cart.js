const { Router } = require("express");
const { authenticateToken } = require("../middlewares/userAuth");
const {
  getCart,
  addToCart,
  updateCartLine,
  deleteCartLine,
  selectAllCart,
} = require("../controllers/cart");

const cartRouter = Router();

cartRouter.use(authenticateToken);

cartRouter.get("/", getCart);
cartRouter.put("/add", addToCart);
cartRouter.patch("/line/:lineId", updateCartLine);
cartRouter.delete("/line/:lineId", deleteCartLine);
cartRouter.patch("/select-all", selectAllCart);

module.exports = { cartRouter };
