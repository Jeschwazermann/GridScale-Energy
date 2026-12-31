export function catalogueRows(items, owner_id) {
  if (!Array.isArray(items) || !items.length || items.length > 500)
    throw new RangeError("Submit 1 to 500 rows.");
  const seen = new Set();
  return items.map((item, i) => {
    const sku = typeof item?.sku === "string" && item.sku.trim().toUpperCase();
    const description =
      typeof item?.description === "string" && item.description.trim();
    const money = (value) =>
      ["number", "string"].includes(typeof value) &&
      /^\d{1,12}(\.\d{1,2})?$/.test(String(value).trim());
    if (
      !sku ||
      !/^[A-Z0-9][A-Z0-9._/-]{0,47}$/.test(sku) ||
      seen.has(sku) ||
      !description ||
      description.length > 240 ||
      !money(item.cost) ||
      !money(item.price)
    )
      throw new RangeError(
        `Check row ${i + 1}. Use a unique SKU, description and two non-negative prices with up to two decimals.`,
      );
    seen.add(sku);
    return {
      owner_id,
      sku,
      description,
      cost: Number(item.cost),
      price: Number(item.price),
    };
  });
}
