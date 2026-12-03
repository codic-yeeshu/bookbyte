const jwt = require("jsonwebtoken");
const env = require("../config/env");

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  if (token == null) {
    return res.status(401).json({ message: "Authentication token required" });
  }

  jwt.verify(token, env.jwtSecret, (err, user) => {
    if (err) {
      return res
        .status(401)
        .json({ message: "Token expired. Please sign in again." });
    }
    req.user = user;
    next();
  });
};

module.exports = { authenticateToken };
