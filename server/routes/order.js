const { Router } = require("express");
const { authenticateToken } = require("../middlewares/userAuth");
const {
  createOrder,
  getMyOrders,
  getOrderByNumber,
  getAllOrders,
  updateStatus,
} = require("../controllers/order");

const orderRouter = Router();

orderRouter.use(authenticateToken);

// Admin routes (registered before /:number so static paths aren't captured)
orderRouter.get("/get-all-orders", getAllOrders);
orderRouter.put("/update-status/:id", updateStatus);

// Legacy history alias
orderRouter.get("/get-order-history", getMyOrders);

// User order routes
orderRouter.post("/", createOrder);
orderRouter.get("/", getMyOrders);
orderRouter.get("/:number", getOrderByNumber);

module.exports = { orderRouter };
