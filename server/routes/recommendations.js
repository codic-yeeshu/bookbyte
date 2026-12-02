const { Router } = require("express");
const { finder } = require("../controllers/recommendations");

const recommendationsRouter = Router();

recommendationsRouter.post("/finder", finder);

module.exports = { recommendationsRouter };
