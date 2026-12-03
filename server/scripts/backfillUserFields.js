const path = require("path");
const mongoose = require("mongoose");
const User = require("../models/user");
const { normalizeLegacyCart } = require("../controllers/cart");
const { normalizeLegacyFavourites, migrateLegacyFavouritesArray } = require("../controllers/favourite");

const hasLegacyCartEntries = (cart) =>
  Array.isArray(cart) &&
  cart.some(
    (item) =>
      !item ||
      typeof item !== "object" ||
      item instanceof mongoose.Types.ObjectId ||
      !item.book
  );

const needsAddressMigration = (user) =>
  (!Array.isArray(user.addresses) || user.addresses.length === 0) &&
  typeof user.address === "string" &&
  user.address.trim().length > 0;

async function backfillUserFields(dryRun) {
  const cursor = User.collection.find(
    {},
    { projection: { username: 1, name: 1, address: 1, addresses: 1, cart: 1, favourites: 1, updatedAt: 1 } }
  );

  let legacyCartUsers = 0;
  let legacyFavouritesUsers = 0;
  let legacyAddressUsers = 0;

  for await (const doc of cursor) {
    if (hasLegacyCartEntries(doc.cart)) {
      legacyCartUsers++;
      if (!dryRun) await normalizeLegacyCart(doc._id);
    }

    const favCheck = migrateLegacyFavouritesArray(
      doc.favourites || [],
      doc.updatedAt ? new Date(doc.updatedAt) : new Date()
    );
    if (favCheck.changed) {
      legacyFavouritesUsers++;
      if (!dryRun) await normalizeLegacyFavourites(doc._id);
    }

    if (needsAddressMigration(doc)) {
      legacyAddressUsers++;
      if (!dryRun) {
        await User.updateOne(
          { _id: doc._id, $or: [{ addresses: { $exists: false } }, { addresses: { $size: 0 } }] },
          {
            $set: {
              addresses: [
                {
                  _id: new mongoose.Types.ObjectId(),
                  label: "Default",
                  name: doc.name || doc.username || "",
                  line1: doc.address.trim(),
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
      }
    }
  }

  if (!dryRun) {
    await User.createIndexes();
  }

  return { legacyCartUsers, legacyFavouritesUsers, legacyAddressUsers };
}

async function main() {
  require("dotenv").config({ path: path.resolve(__dirname, "../.env"), quiet: true });
  const dryRun = process.argv.includes("--dry-run");
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error("Missing MONGO_URI in server/.env");
    process.exit(1);
  }

  await mongoose.connect(uri);
  try {
    const mode = dryRun ? "DRY RUN (no changes written)" : "LIVE BACKFILL";
    console.log(`Running BookByte user fields backfill — ${mode}`);
    const summary = await backfillUserFields(dryRun);
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("User fields backfill failed:", err);
    process.exit(1);
  });
}

module.exports = { needsAddressMigration };
