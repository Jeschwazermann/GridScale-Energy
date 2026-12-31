/* ─── Appliance library ──────────────────────────────────────── */
export const APPLIANCE_LIBRARY = [
  { name: "LED Bulb", power: 9, category: "Lighting" },
  { name: "Fluorescent Tube (2ft)", power: 20, category: "Lighting" },
  { name: "Fluorescent Tube (4ft)", power: 36, category: "Lighting" },
  { name: "Security Light (Outdoor)", power: 30, category: "Lighting" },
  { name: "Ceiling Fan", power: 75, category: "Cooling" },
  { name: "Standing Fan", power: 60, category: "Cooling" },
  { name: "Table Fan", power: 40, category: "Cooling" },
  { name: "AC Unit (1HP)", power: 750, category: "Cooling" },
  { name: "AC Unit (1.5HP)", power: 1100, category: "Cooling" },
  { name: "AC Unit (2HP)", power: 1500, category: "Cooling" },
  { name: "Refrigerator (Small)", power: 100, category: "Kitchen" },
  {
    name: "Refrigerator (Large / Double Door)",
    power: 200,
    category: "Kitchen",
  },
  { name: "Deep Freezer", power: 150, category: "Kitchen" },
  { name: "Microwave", power: 1200, category: "Kitchen" },
  { name: "Electric Kettle", power: 1500, category: "Kitchen" },
  { name: "Blender", power: 400, category: "Kitchen" },
  { name: "Rice Cooker", power: 700, category: "Kitchen" },
  { name: "Electric Cooker (per plate)", power: 1000, category: "Kitchen" },
  { name: "Water Dispenser", power: 500, category: "Kitchen" },
  { name: "Toaster", power: 800, category: "Kitchen" },
  { name: 'LED TV (32")', power: 50, category: "Entertainment" },
  { name: 'LED TV (43")', power: 80, category: "Entertainment" },
  { name: 'LED TV (55")', power: 120, category: "Entertainment" },
  { name: "DSTV Decoder", power: 30, category: "Entertainment" },
  { name: "Sound System / Subwoofer", power: 200, category: "Entertainment" },
  { name: "DVD / Media Player", power: 25, category: "Entertainment" },
  { name: "Laptop", power: 65, category: "Office" },
  { name: "Desktop Computer", power: 200, category: "Office" },
  { name: 'Monitor (24")', power: 30, category: "Office" },
  { name: "WiFi Router", power: 15, category: "Office" },
  { name: "Phone Charger", power: 10, category: "Office" },
  { name: "Printer", power: 400, category: "Office" },
  { name: "Photocopier", power: 1200, category: "Office" },
  { name: "CCTV System (4 cameras)", power: 40, category: "Office" },
  { name: "Water Pump (0.5HP)", power: 370, category: "Utilities" },
  { name: "Water Pump (1HP)", power: 750, category: "Utilities" },
  { name: "Borehole Pump", power: 1500, category: "Utilities" },
  { name: "Electric Iron", power: 1000, category: "Utilities" },
  { name: "Washing Machine", power: 500, category: "Utilities" },
];

/* ─── Generator options ──────────────────────────────────────── */
export const GEN_EFFICIENCY_OPTIONS = [
  { label: "Small gen (Tiger / Keke, 1–2kVA) — ~1.8 kWh/L", value: "1.8" },
  { label: "Medium gen (2.5–5kVA) — ~2.5 kWh/L", value: "2.5" },
  { label: "Large diesel gen (7.5kVA+) — ~3.5 kWh/L", value: "3.5" },
];

/* ─── Hour picker options ────────────────────────────────────── */
export const GRID_HOUR_OPTIONS = [0, 2, 4, 6, 8, 12, 16, 20, 24];
export const GEN_HOUR_OPTIONS = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24];

/* ─── Empty appliance template ───────────────────────────────── */
export const EMPTY_APPLIANCE = {
  name: "",
  power: "",
  hours: "",
  units: "1",
};

/* ─── Smart CAPEX suggestion ─────────────────────────────────── */
export const suggestCapex = (annualKWh) => {
  if (!annualKWh || annualKWh <= 0) return null;
  const dailyWh = (annualKWh * 1000) / 365;
  const systemWatts = (dailyWh / 5) * 1.3;
  const rounded = Math.round((systemWatts * 2500) / 100_000) * 100_000;
  return rounded > 0 ? rounded : null;
};

/* ─── Power supply contextual labels ────────────────────────── */
export const gridHoursLabel = (hrs) => {
  if (hrs === 0)
    return "No grid supply — grid cost engine will not apply load during NEPA hours";
  if (hrs === 24) return "Full 24hr grid supply — no downtime assumed";
  return `${hrs}hrs of NEPA per day`;
};

export const genHoursLabel = (genHrs, gridHrs) => {
  const combined = (gridHrs ?? 0) + genHrs;
  const unpowered = 24 - combined;
  if (unpowered < 0) return null;
  const unpoweredNote =
    unpowered > 0
      ? ` · ${unpowered}hr${unpowered !== 1 ? "s" : ""} unpowered (gen off)`
      : " · No downtime — generator covers all non-NEPA hours";
  return `${genHrs}hrs generator per day${unpoweredNote}`;
};

const positive = (value) => Number.isFinite(Number(value)) && Number(value) > 0;

export function applianceErrors(row) {
  const errors = {};
  if (!positive(row.power)) errors.power = "Enter watts above zero.";
  if (!positive(row.hours) || row.hours > 24)
    errors.hours = "Enter more than 0 and up to 24 hours.";
  if (!positive(row.units) || !Number.isSafeInteger(Number(row.units)))
    errors.units = "Enter a whole number above zero.";
  return errors;
}

export function summarize(rows) {
  const complete = rows.filter(
    (row) => !Object.keys(applianceErrors(row)).length,
  );
  const daily = complete.reduce(
    (sum, row) => sum + (row.power * row.hours * row.units) / 1000,
    0,
  );
  return {
    daily,
    annual: daily * 365,
    units: complete.reduce((sum, row) => sum + Number(row.units), 0),
    incomplete: rows.length - complete.length,
    suggestion: suggestCapex(daily * 365),
  };
}

export function settingsErrors(settings) {
  const {
    grid,
    generator,
    gridHours,
    genHours,
    gridTariff,
    efficiency,
    fuelPrice,
    capex,
    lifespan,
  } = settings;
  const errors = {};
  if (!grid && !generator) errors.sources = "Choose grid, generator or both.";
  if (grid && !positive(gridTariff))
    errors.gridTariff = "Enter a positive tariff.";
  if (generator && !positive(fuelPrice))
    errors.fuelPrice = "Enter a positive fuel price.";
  if (generator && !positive(efficiency))
    errors.efficiency = "Select a generator size.";
  if (gridHours == null)
    errors.gridHours =
      "Select supply hours, including zero if there is no grid.";
  if (generator && genHours == null)
    errors.genHours = "Select generator hours.";
  if (generator && gridHours + genHours > 24)
    errors.genHours =
      "Combined supply exceeds 24 hours. Reduce grid or generator hours.";
  if (!positive(capex)) errors.capex = "Enter a positive installed cost.";
  if (!positive(lifespan) || !Number.isInteger(Number(lifespan)))
    errors.lifespan = "Enter whole years above zero.";
  return errors;
}

export function assessmentPayload(customerId, rows, settings) {
  return {
    customerId,
    appliances: rows.map(({ power, hours, units }) => ({
      power: Number(power),
      hours: Number(hours),
      units: Number(units),
      days: 365,
    })),
    capex: Number(settings.capex),
    lifespan: Number(settings.lifespan),
    gridHours: settings.gridHours,
    ...(settings.grid && { gridTariff: Number(settings.gridTariff) }),
    ...(settings.generator && {
      fuelPrice: Number(settings.fuelPrice),
      efficiency: Number(settings.efficiency),
      genHours: settings.genHours,
    }),
  };
}
