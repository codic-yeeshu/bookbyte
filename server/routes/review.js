const { Router } = require("express");
const { authenticateToken } = require("../middlewares/userAuth");
const { updateReview, deleteReview } = require("../controllers/review");

const reviewRouter = Router();

reviewRouter.use(authenticateToken);
reviewRouter.put("/:id", updateReview);
reviewRouter.delete("/:id", deleteReview);

module.exports = { reviewRouter };
