const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parsePositiveInt = (raw, fallback) => {
  if (raw === undefined || raw === null || raw === "") return { value: fallback };
  if (typeof raw === "boolean") return { invalid: true };
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) return { invalid: true };
  return { value };
};

module.exports = { escapeRegex, parsePositiveInt };
