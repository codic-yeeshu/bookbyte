const { Router } = require("express");
const { authenticateToken } = require("../middlewares/userAuth");
const {
  getCollections,
  getCollectionBySlug,
  getAllCollectionsAdmin,
  createCollection,
  updateCollection,
  deleteCollection,
} = require("../controllers/collection");

const collectionRouter = Router();

// Admin routes (registered before /:slug so static paths aren't captured)
collectionRouter.get("/admin/all", authenticateToken, getAllCollectionsAdmin);
collectionRouter.post("/", authenticateToken, createCollection);
collectionRouter.put("/:id", authenticateToken, updateCollection);
collectionRouter.delete("/:id", authenticateToken, deleteCollection);

// Public routes
collectionRouter.get("/", getCollections);
collectionRouter.get("/:slug", getCollectionBySlug);

module.exports = { collectionRouter };
