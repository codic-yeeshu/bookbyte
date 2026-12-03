const bcrypt = require("bcrypt");
const mongoose = require("mongoose");
const User = require("../models/user");
const Order = require("../models/order");
const Review = require("../models/review");
const { normalizeLegacyCart } = require("./cart");
const { normalizeLegacyFavourites } = require("./favourite");
const { countBooksBought } = require("./order");

const THEMES = new Set(["light", "dark", "system"]);
const PAYMENT_TYPES = new Set(["upi", "card"]);
const FORBIDDEN_CARD_FIELDS = ["cardNumber", "number", "pan", "cvv", "cvc", "expiry"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VPA_RE = /^[^\s@]+@[^\s@]+$/;
const LAST4_RE = /^\d{4}$/;

const extractProfileFields = (body = {}) => {
  const fields = {};

  if (body.name !== undefined) {
    if (typeof body.name !== "string") return { error: "name must be a string" };
    const trimmed = body.name.trim();
    if (trimmed.length > 80) return { error: "name must be 80 characters or fewer" };
    fields.name = trimmed;
  }

  if (body.email !== undefined) {
    if (typeof body.email !== "string") return { error: "email must be a string" };
    const normalized = body.email.trim().toLowerCase();
    if (!EMAIL_RE.test(normalized)) return { error: "Invalid email address" };
    fields.email = normalized;
  }

  if (body.avatar !== undefined) {
    if (typeof body.avatar !== "string") return { error: "avatar must be a string" };
    const trimmed = body.avatar.trim();
    if (trimmed && !/^https?:\/\/\S+$/i.test(trimmed)) {
      return { error: "avatar must be a valid http(s) URL" };
    }
    fields.avatar = trimmed;
  }

  if (Object.keys(fields).length === 0) {
    return { error: "At least one field (name, email, avatar) is required" };
  }

  return { fields };
};

const validatePasswordChange = (body = {}) => {
  const { currentPassword, newPassword } = body;
  if (typeof currentPassword !== "string" || !currentPassword) {
    return { error: "currentPassword is required" };
  }
  if (typeof newPassword !== "string" || newPassword.length < 6) {
    return { error: "New password must be at least 6 characters" };
  }
  if (newPassword === currentPassword) {
    return { error: "New password must be different from current password" };
  }
  return { currentPassword, newPassword };
};

const extractAddressFields = (body = {}, { partial = false } = {}) => {
  const fields = {};
  const strKeys = ["label", "name", "line1", "line2", "city", "state", "pincode", "phone"];

  for (const key of strKeys) {
    if (body[key] !== undefined && body[key] !== null) {
      if (typeof body[key] !== "string") {
        return { error: `${key} must be a string` };
      }
      fields[key] = body[key].trim();
    }
  }

  if (!partial && !fields.line1) {
    return { error: "line1 is required" };
  }
  if (partial && body.line1 !== undefined && !fields.line1) {
    return { error: "line1 cannot be empty" };
  }

  if (body.isDefault !== undefined) {
    if (typeof body.isDefault !== "boolean") {
      return { error: "isDefault must be a boolean" };
    }
    fields.isDefault = body.isDefault;
  }

  if (partial && Object.keys(fields).length === 0) {
    return { error: "At least one address field is required" };
  }

  return { fields };
};

const extractPaymentMethodFields = (body = {}) => {
  for (const key of FORBIDDEN_CARD_FIELDS) {
    if (body[key] !== undefined) {
      return { error: "Raw card details are not accepted; send only type, label, last4/vpa, and token" };
    }
  }

  const rawType = typeof body.type === "string" ? body.type.trim().toLowerCase() : "";
  if (!PAYMENT_TYPES.has(rawType)) {
    return { error: "type must be 'upi' or 'card'" };
  }

  const fields = { type: rawType };

  if (body.label !== undefined && body.label !== null) {
    if (typeof body.label !== "string") return { error: "label must be a string" };
    fields.label = body.label.trim();
  }

  if (rawType === "card") {
    const last4 = typeof body.last4 === "string" ? body.last4.trim() : "";
    if (!LAST4_RE.test(last4)) {
      return { error: "last4 must be exactly 4 digits" };
    }
    fields.last4 = last4;
  } else {
    const vpa = typeof body.vpa === "string" ? body.vpa.trim().toLowerCase() : "";
    if (!VPA_RE.test(vpa)) {
      return { error: "Invalid UPI VPA" };
    }
    fields.vpa = vpa;
  }

  if (body.token !== undefined && body.token !== null) {
    if (typeof body.token !== "string") return { error: "token must be a string" };
    const trimmed = body.token.trim();
    if (trimmed) fields.token = trimmed;
  }

  if (body.isDefault !== undefined) {
    if (typeof body.isDefault !== "boolean") {
      return { error: "isDefault must be a boolean" };
    }
    fields.isDefault = body.isDefault;
  }

  return { fields };
};

const extractPreferencesFields = (body = {}) => {
  const fields = {};

  if (body.theme !== undefined) {
    const t = typeof body.theme === "string" ? body.theme.trim().toLowerCase() : "";
    if (!THEMES.has(t)) {
      return { error: "theme must be 'light', 'dark', or 'system'" };
    }
    fields.theme = t;
  }

  if (body.newsletter !== undefined) {
    if (typeof body.newsletter !== "boolean") {
      return { error: "newsletter must be a boolean" };
    }
    fields.newsletter = body.newsletter;
  }

  if (Object.keys(fields).length === 0) {
    return { error: "At least one preference (theme, newsletter) is required" };
  }

  return { fields };
};

const sanitizePaymentMethod = (pm) => ({
  _id: pm._id,
  type: pm.type,
  label: pm.label || "",
  ...(pm.last4 && { last4: pm.last4 }),
  ...(pm.vpa && { vpa: pm.vpa }),
  isDefault: Boolean(pm.isDefault),
});

const syncDefaultAddressString = (userData) => {
  const def = userData.addresses.find((a) => a.isDefault) || userData.addresses[0];
  userData.address = def ? def.line1 : "";
};

// Lazily migrate legacy User.address string into a default addresses[] entry.
const normalizeLegacyAddress = async (userId) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) return;
  const userData = await User.findById(userId)
    .select("username name address addresses")
    .lean();
  if (!userData) return;
  if (Array.isArray(userData.addresses) && userData.addresses.length > 0) return;
  if (typeof userData.address !== "string" || !userData.address.trim()) return;

  await User.updateOne(
    { _id: userId, $or: [{ addresses: { $exists: false } }, { addresses: { $size: 0 } }] },
    {
      $set: {
        addresses: [
          {
            _id: new mongoose.Types.ObjectId(),
            label: "Default",
            name: userData.name || userData.username || "",
            line1: userData.address.trim(),
            line2: "",
            city: "",
            state: "",
            pincode: "",
            phone: "",
            isDefault: true,
          },
        ],
      },
    }
  );
};

const getUserInfo = async (req, res) => {
  try {
    const { id } = req.user;
    await Promise.all([
      normalizeLegacyCart(id),
      normalizeLegacyFavourites(id),
      normalizeLegacyAddress(id),
    ]);

    const data = await User.findById(id).select("-password");
    if (!data) return res.status(404).json({ message: "User not found" });
    return res.status(200).json(data);
  } catch (error) {
    console.error("Error in user controller, getUserInfo:", error);
    return res.status(500).json({ message: "Internal Server error" });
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

const updateProfile = async (req, res) => {
  try {
    const { fields, error } = extractProfileFields(req.body);
    if (error) return res.status(400).json({ message: error });

    const { id } = req.user;
    const userData = await User.findById(id).select("-password");
    if (!userData) return res.status(404).json({ message: "User not found" });

    if (fields.email && fields.email !== userData.email.toLowerCase()) {
      const escapedEmail = fields.email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const taken = await User.exists({
        email: new RegExp(`^${escapedEmail}$`, "i"),
        _id: { $ne: id },
      });
      if (taken) return res.status(409).json({ message: "Email is already in use" });
      userData.email = fields.email;
      // shortcut: marks emailVerified=false until verification email transport is added in #24
      userData.emailVerified = false;
    }

    if (fields.name !== undefined) userData.name = fields.name;
    if (fields.avatar !== undefined) userData.avatar = fields.avatar;

    await userData.save();
    return res.status(200).json({
      status: "Success",
      message: "Profile updated.",
      data: userData,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Email is already in use" });
    }
    console.error("Error in user controller, updateProfile:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const changePassword = async (req, res) => {
  try {
    const parsed = validatePasswordChange(req.body);
    if (parsed.error) return res.status(400).json({ message: parsed.error });

    const { id } = req.user;
    const userData = await User.findById(id).select("password");
    if (!userData) return res.status(404).json({ message: "User not found" });

    const matches = await bcrypt.compare(parsed.currentPassword, userData.password);
    if (!matches) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }

    userData.password = await bcrypt.hash(parsed.newPassword, 10);
    await userData.save();

    return res.status(200).json({
      status: "Success",
      message: "Password updated.",
    });
  } catch (error) {
    console.error("Error in user controller, changePassword:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getAddresses = async (req, res) => {
  try {
    const { id } = req.user;
    await normalizeLegacyAddress(id);
    const userData = await User.findById(id).select("addresses").lean();
    if (!userData) return res.status(404).json({ message: "User not found" });
    return res.status(200).json({
      status: "Success",
      data: userData.addresses || [],
    });
  } catch (error) {
    console.error("Error in user controller, getAddresses:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const addAddress = async (req, res) => {
  try {
    const { fields, error } = extractAddressFields(req.body);
    if (error) return res.status(400).json({ message: error });

    const { id } = req.user;
    await normalizeLegacyAddress(id);
    const userData = await User.findById(id);
    if (!userData) return res.status(404).json({ message: "User not found" });

    const makeDefault = fields.isDefault === true || userData.addresses.length === 0;
    if (makeDefault) {
      for (const a of userData.addresses) a.isDefault = false;
    }

    userData.addresses.push({ ...fields, isDefault: makeDefault });
    syncDefaultAddressString(userData);
    await userData.save();

    const created = userData.addresses[userData.addresses.length - 1];
    return res.status(201).json({
      status: "Success",
      message: "Address added.",
      address: created,
      data: userData.addresses,
    });
  } catch (error) {
    console.error("Error in user controller, addAddress:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updateAddressById = async (req, res) => {
  try {
    const { addressId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(addressId)) {
      return res.status(400).json({ message: "Invalid address ID" });
    }
    const { fields, error } = extractAddressFields(req.body, { partial: true });
    if (error) return res.status(400).json({ message: error });

    const { id } = req.user;
    await normalizeLegacyAddress(id);
    const userData = await User.findById(id);
    if (!userData) return res.status(404).json({ message: "User not found" });

    const addr = userData.addresses.id(addressId);
    if (!addr) return res.status(404).json({ message: "Address not found" });

    if (fields.isDefault === true) {
      for (const a of userData.addresses) a.isDefault = false;
    }
    Object.assign(addr, fields);
    if (!userData.addresses.some((a) => a.isDefault) && userData.addresses.length > 0) {
      userData.addresses[0].isDefault = true;
    }
    syncDefaultAddressString(userData);
    await userData.save();

    return res.status(200).json({
      status: "Success",
      message: "Address updated.",
      address: addr,
      data: userData.addresses,
    });
  } catch (error) {
    console.error("Error in user controller, updateAddressById:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const deleteAddress = async (req, res) => {
  try {
    const { addressId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(addressId)) {
      return res.status(400).json({ message: "Invalid address ID" });
    }

    const { id } = req.user;
    await normalizeLegacyAddress(id);
    const userData = await User.findById(id);
    if (!userData) return res.status(404).json({ message: "User not found" });

    const addr = userData.addresses.id(addressId);
    if (!addr) return res.status(404).json({ message: "Address not found" });

    const wasDefault = addr.isDefault;
    addr.deleteOne();
    if (wasDefault && userData.addresses.length > 0) {
      userData.addresses[0].isDefault = true;
    }
    syncDefaultAddressString(userData);
    await userData.save();

    return res.status(200).json({
      status: "Success",
      message: "Address deleted.",
      data: userData.addresses,
    });
  } catch (error) {
    console.error("Error in user controller, deleteAddress:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const getPaymentMethods = async (req, res) => {
  try {
    const { id } = req.user;
    const userData = await User.findById(id).select("paymentMethods").lean();
    if (!userData) return res.status(404).json({ message: "User not found" });
    return res.status(200).json({
      status: "Success",
      data: (userData.paymentMethods || []).map(sanitizePaymentMethod),
    });
  } catch (error) {
    console.error("Error in user controller, getPaymentMethods:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const addPaymentMethod = async (req, res) => {
  try {
    const { fields, error } = extractPaymentMethodFields(req.body);
    if (error) return res.status(400).json({ message: error });

    const { id } = req.user;
    const userData = await User.findById(id);
    if (!userData) return res.status(404).json({ message: "User not found" });

    const makeDefault = fields.isDefault === true || userData.paymentMethods.length === 0;
    if (makeDefault) {
      for (const pm of userData.paymentMethods) pm.isDefault = false;
    }

    userData.paymentMethods.push({ ...fields, isDefault: makeDefault });
    await userData.save();

    const sanitized = userData.paymentMethods.map(sanitizePaymentMethod);
    return res.status(201).json({
      status: "Success",
      message: "Payment method added.",
      paymentMethod: sanitized[sanitized.length - 1],
      data: sanitized,
    });
  } catch (error) {
    console.error("Error in user controller, addPaymentMethod:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const deletePaymentMethod = async (req, res) => {
  try {
    const { methodId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(methodId)) {
      return res.status(400).json({ message: "Invalid payment method ID" });
    }

    const { id } = req.user;
    const userData = await User.findById(id);
    if (!userData) return res.status(404).json({ message: "User not found" });

    const pm = userData.paymentMethods.id(methodId);
    if (!pm) return res.status(404).json({ message: "Payment method not found" });

    const wasDefault = pm.isDefault;
    pm.deleteOne();
    if (wasDefault && userData.paymentMethods.length > 0) {
      userData.paymentMethods[0].isDefault = true;
    }
    await userData.save();

    return res.status(200).json({
      status: "Success",
      message: "Payment method removed.",
      data: userData.paymentMethods.map(sanitizePaymentMethod),
    });
  } catch (error) {
    console.error("Error in user controller, deletePaymentMethod:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

const updatePreferences = async (req, res) => {
  try {
    const { fields, error } = extractPreferencesFields(req.body);
    if (error) return res.status(400).json({ message: error });

    const { id } = req.user;
    const userData = await User.findById(id);
    if (!userData) return res.status(404).json({ message: "User not found" });

    userData.preferences = {
      theme: fields.theme ?? userData.preferences?.theme ?? "system",
      newsletter: fields.newsletter ?? userData.preferences?.newsletter ?? false,
    };
    await userData.save();

    return res.status(200).json({
      status: "Success",
      message: "Preferences updated.",
      data: userData.preferences,
    });
  } catch (error) {
    console.error("Error in user controller, updatePreferences:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

// Legacy free-text address updater kept in sync with addresses[].
const updateAddress = async (req, res) => {
  try {
    const raw = typeof req.body?.address === "string" ? req.body.address.trim() : "";
    if (!raw) return res.status(400).json({ message: "address is required" });

    const { id } = req.user;
    await normalizeLegacyAddress(id);
    const userData = await User.findById(id);
    if (!userData) return res.status(404).json({ message: "User not found" });

    userData.address = raw;
    const def = userData.addresses.find((a) => a.isDefault) || userData.addresses[0];
    if (def) {
      def.line1 = raw;
    } else {
      userData.addresses.push({
        label: "Default",
        name: userData.name || userData.username || "",
        line1: raw,
        isDefault: true,
      });
    }
    await userData.save();

    return res.status(200).json({ message: "Address Updated Successfully" });
  } catch (error) {
    console.error("Error in user controller, updateAddress:", error);
    return res.status(500).json({ message: "Internal Server error" });
  }
};

module.exports = {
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
  normalizeLegacyAddress,
  extractProfileFields,
  validatePasswordChange,
  extractAddressFields,
  extractPaymentMethodFields,
  extractPreferencesFields,
  sanitizePaymentMethod,
};
