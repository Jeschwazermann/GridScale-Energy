// Each input tuple contains label with unit, example, minimum and maximum.
const percent = (label, value) => [label + " (%)", value, 0.01, 100];
const positive = (label, value) => [label, value, 0.001, 1e9];
const cost = (label) => [label + " (₦)", 0, 0, 1e12];
const tools = {
  pv: {
    title: "Solar array",
    fields: [
      positive("Daily demand (kWh)", 12),
      ["Peak sun hours", 4.5, 0.01, 24],
      percent("Performance ratio", 75),
      positive("Panel rating (W)", 550),
      positive("Panel area (m²)", 2.6),
    ],
    assumption:
      "Daily energy divided by effective sun hours. Area excludes gaps and access paths.",
    run(load, sun, ratio, watts, area) {
      const panels = Math.ceil((load * 100000) / (sun * ratio * watts));
      return {
        Panels: panels,
        "Array (kWp)": (panels * watts) / 1000,
        "Panel area (m²)": panels * area,
        "Daily yield (kWh)": (panels * watts * sun * ratio) / 100000,
      };
    },
  },
  battery: {
    title: "Battery backup",
    fields: [
      positive("Average load (kW)", 1.5),
      positive("Backup (hours)", 6),
      positive("Battery unit (kWh)", 5.12),
      percent("Depth of discharge", 80),
      percent("Inverter efficiency", 92),
    ],
    assumption:
      "Constant load at rated capacity. Check battery current limits separately.",
    run(load, hours, capacity, depth, efficiency) {
      const usable = (capacity * depth * efficiency) / 10000;
      const units = Math.ceil((load * hours) / usable);
      return {
        Batteries: units,
        "Installed (kWh)": units * capacity,
        "Usable AC (kWh)": units * usable,
        "Backup (hours)": (units * usable) / load,
      };
    },
  },
  inverter: {
    title: "Inverter demand",
    fields: [
      positive("Simultaneous load (kW)", 3),
      ["Power factor", 0.8, 0.01, 1],
      ["Headroom (%)", 25, 0, 200],
      positive("Total starting demand (kVA)", 6),
    ],
    assumption:
      "Compare both ratings against the datasheet, including the required surge duration.",
    run(load, pf, margin, surge) {
      const kw = load * (1 + margin / 100);
      return {
        "Continuous (kW)": kw,
        "Continuous (kVA)": kw / pf,
        "Peak required (kVA)": Math.max(surge, kw / pf),
      };
    },
  },
  hybrid: {
    title: "Grid and generator",
    fields: [
      positive("Daily demand (kWh)", 12),
      ["Grid share (%)", 50, 0, 100],
      ["Solar share (%)", 25, 0, 100],
      positive("Grid (₦/kWh)", 210),
      positive("Fuel (₦/litre)", 1000),
      positive("Generator (kWh/litre)", 2),
    ],
    assumption:
      "Generator covers remaining energy. Annual operating expenses exclude maintenance and capital costs.",
    run(load, grid, solar, tariff, fuel, efficiency) {
      if (grid + solar > 100)
        throw new RangeError("Combined shares exceed 100%.");
      const litres = (load * (100 - grid - solar)) / (100 * efficiency);
      return {
        "Fuel (litres/day)": litres,
        "Grid (₦/year)": load * grid * tariff * 3.65,
        "Fuel (₦/year)": litres * fuel * 365,
        "Total (₦/year)": load * grid * tariff * 3.65 + litres * fuel * 365,
      };
    },
  },
  pricing: {
    title: "Project margin",
    fields: [
      positive("Equipment (₦)", 2500000),
      cost("Labour"),
      cost("Logistics"),
      cost("Overheads"),
      ["Target gross margin (%)", 20, 0, 99],
    ],
    assumption:
      "Selling price equals total cost divided by one minus the margin. Excludes tax.",
    run(parts, labour, logistics, overhead, margin) {
      const total = parts + labour + logistics + overhead;
      const price = total / (1 - margin / 100);
      return {
        "Cost (₦)": total,
        "Selling price (₦)": price,
        "Gross profit (₦)": price - total,
      };
    },
  },
  investment: {
    title: "Investment returns",
    fields: [
      positive("Investment (₦)", 3000000),
      positive("Annual net savings (₦)", 650000),
      ["Discount rate (%)", 15, 0, 100],
      ["Years", 10, 1, 50],
    ],
    assumption:
      "Constant annual net savings paid at year-end. Simple payback assumes savings continue.",
    run(capital, savings, rate, years) {
      if (!Number.isInteger(years)) throw new RangeError("Enter whole years.");
      let npv = -capital;
      for (let i = 1; i <= years; i++) npv += savings / (1 + rate / 100) ** i;
      return {
        "Simple payback (years)": capital / savings,
        "Lifetime ROI (%)": ((years * savings) / capital - 1) * 100,
        "NPV (₦)": npv,
      };
    },
  },
};

export const catalogue = Object.entries(tools).map(
  ([id, { title, fields, assumption }]) => ({ id, title, fields, assumption }),
);
export function calculateScenario(id, inputs) {
  const tool = typeof id === "string" && Object.hasOwn(tools, id) && tools[id];
  if (!tool || !Array.isArray(inputs) || inputs.length !== tool.fields.length)
    throw new RangeError("Invalid tool or input count.");
  tool.fields.forEach(([label, , min, max], i) => {
    if (!Number.isFinite(inputs[i]) || inputs[i] < min || inputs[i] > max)
      throw new RangeError("Check " + label);
  });
  return { version: 1, tool: id, inputs, results: tool.run(...inputs) };
}
