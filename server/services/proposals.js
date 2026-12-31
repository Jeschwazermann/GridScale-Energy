export function proposalOption(name, items) {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.length > 64 ||
    !Array.isArray(items) ||
    !items.length ||
    items.length > 200
  )
    throw new RangeError("Provide a name and 1–200 items.");
  let subtotal = 0;
  const lines = items.map((item) => {
    const description =
      typeof item?.description === "string" && item.description.trim();
    const quantity = Number(item?.quantity);
    const price = String(item?.unitPrice);
    if (
      !description ||
      description.length > 500 ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      !/^\d{1,12}(\.\d{1,2})?$/.test(price)
    )
      throw new RangeError("Check quantities, descriptions and prices.");
    const unitPrice = Number(price);
    subtotal += quantity * Math.round(unitPrice * 100);
    return { description, quantity, unitPrice };
  });
  if (!Number.isSafeInteger(subtotal) || subtotal > 1e15)
    throw new RangeError("Total exceeds quotation limit.");
  const vat = Math.round(subtotal * 0.075);
  return {
    name: name.trim(),
    items: lines,
    subtotal: subtotal / 100,
    vat: vat / 100,
    total: (subtotal + vat) / 100,
  };
}

export function proposalExpiry(date, now = Date.now()) {
  const cap = now + 30 * 86400000;
  const end = date
    ? Date.parse(String(date).slice(0, 10) + "T23:59:59.999+01:00")
    : cap;
  if (!(end > now))
    throw new RangeError("Update the validity date before sharing.");
  return new Date(Math.min(end, cap)).toISOString();
}

export function publicProposal(row) {
  const { payment_terms, validity_date, notes } = row.snapshot;
  const text = (value) => (typeof value === "string" ? value : "");
  return {
    company: row.company,
    revision: row.revision,
    options: row.options,
    expires: row.expires_at,
    terms: text(payment_terms),
    validity: text(validity_date),
    notes: text(notes),
    decision: row.decision,
    selected: row.selected_option,
  };
}
