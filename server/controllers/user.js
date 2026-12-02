const user = require("../models/user");
const { normalizeLegacyCart } = require("./cart");
const { normalizeLegacyFavourites } = require("./favourite");

const getUserInfo = async (req, res) => {
  try {
    const { id } = req.user;
    await Promise.all([normalizeLegacyCart(id), normalizeLegacyFavourites(id)]);

    const data = await user.findById(id).select("-password");
    return res.status(200).json(data);
  } catch (error) {
    res.status(500).json({ message: "Internal Server error" });
  }
};

const updateAddress = async (req, res) => {
  try {
    const { id } = req.user;
    const { address } = req.body;
    await user.findByIdAndUpdate(id, { address });
    return res.status(200).json({ message: "Address Updated Successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server error" });
  }
};

module.exports = { updateAddress, getUserInfo };
