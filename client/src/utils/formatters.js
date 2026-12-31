const locale = "en-NG";
const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
const currency = new Intl.NumberFormat(locale, {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});
const compactCurrency = new Intl.NumberFormat(locale, {
  style: "currency",
  currency: "NGN",
  notation: "compact",
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

function valid(value) {
  return (
    (typeof value === "number" ||
      (typeof value === "string" && value.trim() !== "")) &&
    Number.isFinite(Number(value))
  );
}

export function formatNaira(value, { compact = false } = {}) {
  return valid(value)
    ? (compact ? compactCurrency : currency).format(value)
    : "—";
}

export function formatEnergy(value, unit = "kWh") {
  return valid(value) ? `${number.format(value)} ${unit}` : "—";
}

export const formatCapacity = (value) => formatEnergy(value, "kWp");
// Pass percentage points, e.g. 7.5 for VAT.
export const formatPercent = (value) =>
  valid(value) ? `${number.format(value)}%` : "—";

export function formatDate(value, { year = true } = {}) {
  if (value == null || value === "") return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(locale, {
        day: "numeric",
        month: "short",
        year: year ? "numeric" : undefined,
        timeZone: "Africa/Lagos",
      });
}
