const express = require("express");
const app = express();
const cors = require("cors");
const swaggerUi = require("swagger-ui-express");
const openapi = require("./openapi.json");
require("dotenv").config();

const allowedOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.set("trust proxy", 1);
app.use(
  cors({
    origin: allowedOrigins.length ? allowedOrigins : true,
    credentials: true,
  })
);
app.use(express.json());
require("./config/dbConn");

const PORT = process.env.PORT;

const { authRouter } = require("./routes/auth");
const { userRouter } = require("./routes/user");
const { bookRouter } = require("./routes/book");
const { favouriteRouter } = require("./routes/favourite");
const { cartRouter } = require("./routes/cart");
const { orderRouter } = require("./routes/order");
const { newsletterRouter } = require("./routes/newsletter");
const { genreRouter } = require("./routes/genre");
const { curationRouter } = require("./routes/curation");
const { reviewRouter } = require("./routes/review");
const { recommendationsRouter } = require("./routes/recommendations");
const { authorRouter } = require("./routes/author");
const { collectionRouter } = require("./routes/collection");
const { journalRouter } = require("./routes/journal");

app.get("/", (req, res) => {
  console.log("ping fired")
  res.send("Hello from BookByte server...");
});

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/api-docs.json", (req, res) => {
  res.json(openapi);
});
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openapi));

// routes
app.use("/api/auth", authRouter);
app.use("/api/user", userRouter);
app.use("/api/book", bookRouter);
app.use("/api/favourite", favouriteRouter);
app.use("/api/cart", cartRouter);
app.use("/api/order", orderRouter);
app.use("/api/newsletter", newsletterRouter);
app.use("/api/genre", genreRouter);
app.use("/api/curation", curationRouter);
app.use("/api/review", reviewRouter);
app.use("/api/recommendations", recommendationsRouter);
app.use("/api/author", authorRouter);
app.use("/api/collections", collectionRouter);
app.use("/api/journal", journalRouter);

app.listen(PORT, () => {
  console.log(`SERVER IS UP ON PORT ${PORT}`, `http://localhost:${PORT}`);
});

module.exports = app;
