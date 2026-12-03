const userRouter = require("express").Router();
const {
  getUserInfo,
  getUserStats,
  updateProfile,
  changePassword,
  getAddresses,
  addAddress,
  updateAddressById,
  deleteAddress,
  getPaymentMethods,
  addPaymentMethod,
  deletePaymentMethod,
  updatePreferences,
  updateAddress,
} = require("../controllers/user");
const { authenticateToken } = require("../middlewares/userAuth");

userRouter.use(authenticateToken);

// Legacy & stats endpoints
userRouter.get("/get-user-information", getUserInfo);
userRouter.get("/stats", getUserStats);
userRouter.put("/update-address", updateAddress);

// Account profile & password
userRouter.patch("/me", updateProfile);
userRouter.put("/me/password", changePassword);

// Address book
userRouter.get("/me/addresses", getAddresses);
userRouter.post("/me/addresses", addAddress);
userRouter.patch("/me/addresses/:addressId", updateAddressById);
userRouter.delete("/me/addresses/:addressId", deleteAddress);

// Saved payment methods (tokenized only)
userRouter.get("/me/payment-methods", getPaymentMethods);
userRouter.post("/me/payment-methods", addPaymentMethod);
userRouter.delete("/me/payment-methods/:methodId", deletePaymentMethod);

// Preferences
userRouter.patch("/me/preferences", updatePreferences);

module.exports = { userRouter };
