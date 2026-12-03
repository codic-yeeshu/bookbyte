const { Router } = require("express");
const { authenticateToken } = require("../middlewares/userAuth");
const {
  finder,
  getForYou,
  updateForYouPreferences,
} = require("../controllers/recommendations");

const recommendationsRouter = Router();

recommendationsRouter.post("/finder", finder);
recommendationsRouter.get("/for-you", authenticateToken, getForYou);
recommendationsRouter.put("/for-you", authenticateToken, updateForYouPreferences);

module.exports = { recommendationsRouter };
