const { Router } = require("express");
const { authenticateToken } = require("../middlewares/userAuth");
const {
  getLanding,
  listPicks,
  createPick,
  updatePick,
  deletePick,
  listCurationLists,
  createCurationList,
  updateCurationList,
  deleteCurationList,
} = require("../controllers/curation");

const curationRouter = Router();

curationRouter.get("/landing", getLanding);

curationRouter.get("/picks", listPicks);
curationRouter.post("/picks", authenticateToken, createPick);
curationRouter.put("/picks/:id", authenticateToken, updatePick);
curationRouter.delete("/picks/:id", authenticateToken, deletePick);

curationRouter.get("/lists", listCurationLists);
curationRouter.post("/lists", authenticateToken, createCurationList);
curationRouter.put("/lists/:id", authenticateToken, updateCurationList);
curationRouter.delete("/lists/:id", authenticateToken, deleteCurationList);

module.exports = { curationRouter };
