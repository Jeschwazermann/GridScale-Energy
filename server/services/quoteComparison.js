import { AppError } from "../utils/AppError.js";

export function anonymousBrief(snapshot) {
  const { energy } = snapshot.result;
  const { panels, battery } = snapshot.sizing;
  return {
    dailyKWh: energy.dailyKWh,
    peakKW: energy.peakLoadKw,
    pvKWp: panels.totalKwp,
    batteryKWh: battery.totalKwh,
    loads: snapshot.inputs.appliances.map(({ power, hours, units }) => ({
      power,
      hours,
      units,
    })),
  };
}

export function validateOffer(input) {
  const offer = {};
  for (const key of [
    "inverterKva",
    "solarKwp",
    "batteryKwh",
    "backupHours",
    "price",
    "installation",
    "warrantyMonths",
    "leadDays",
  ]) {
    const value = input?.[key];
    const integer = ["warrantyMonths", "leadDays"].includes(key);
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      value > 1e12 ||
      (integer && !Number.isInteger(value)) ||
      (["price", "inverterKva", "solarKwp"].includes(key) && value === 0)
    )
      throw new AppError("Check the value for " + key + ".", 400);
    offer[key] = value;
  }
  if (offer.price < offer.installation)
    throw new AppError("Total must include installation.", 400);
  for (const key of ["equipment", "exclusions"]) {
    const text = input?.[key];
    if (
      typeof text !== "string" ||
      !text.trim() ||
      text.length > 500 ||
      /@|https?:|www\.|\d{9}/i.test(text)
    )
      throw new AppError(
        "Enter equipment and exclusions without contact details or links.",
        400,
      );
    offer[key] = text.trim();
  }
  return offer;
}
