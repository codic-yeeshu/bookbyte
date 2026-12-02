const User = require("../models/user");
const Order = require("../models/order");
const Review = require("../models/review");
const { normalizeLegacyCart } = require("./cart");
const { normalizeLegacyFavourites } = require("./favourite");
const { countBooksBought } = require("./order");

const getUserInfo = async (req, res) => {
  try {
    const { id } = req.user;
    await Promise.all([normalizeLegacyCart(id), normalizeLegacyFavourites(id)]);

    const data = await User.findById(id).select("-password");
    return res.status(200).json(data);
  } catch (error) {
    res.status(500).json({ message: "Internal Server error" });
  }
};

const getUserStats = async (req, res) => {
  try {
    const { id } = req.user;
    const [userData, orders, reviewsWritten] = await Promise.all([
      User.findById(id).select("favourites").lean(),
      Order.find({ user: id }).select("items.qty book status").lean(),
      Review.countDocuments({ user: id }),
    ]);
    if (!userData) return res.status(404).json({ message: "User not found" });

    return res.status(200).json({
      status: "Success",
      booksBought: countBooksBought(orders),
      shelfCount: Array.isArray(userData.favourites) ? userData.favourites.length : 0,
      reviewsWritten,
    });
  } catch (error) {
    console.error("Error in user controller, getUserStats:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updateAddress = async (req, res) => {
  try {
    const { id } = req.user;
    const { address } = req.body;
    await User.findByIdAndUpdate(id, { address });
    return res.status(200).json({ message: "Address Updated Successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server error" });
  }
};

module.exports = { updateAddress, getUserInfo, getUserStats };
