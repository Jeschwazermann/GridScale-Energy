import { amount, label, check } from "./equipment.js";

// [caption, default, minimum, maximum, whole numbers only]
export const parameters = {
  growth: ["Load growth (%)", 10, 0, 100],
  backup: ["Balanced storage target (h)", 8, 1, 24, true],
  dod: ["Usable depth (%)", 80, 10, 100],
  efficiency: ["DC to AC (%)", 92, 50, 100],
  charge: ["Storage charge efficiency (%)", 95, 50, 100],
  loss: ["Array losses incl. shading (%)", 20, 0, 90],
  cold: ["Minimum cell °C", -2, -40, 25],
  hot: ["Hot Vmp reduction (%)", 18, 0, 50],
  rise: ["Cold Vmp increase (%)", 10, 0, 50],
  roofX: ["Clear roof width (m)", 10, 0, 500],
  roofY: ["Clear slope length (m)", 6, 0, 500],
  gap: ["Module gap (mm)", 25, 0, 500],
  acRun: ["AC one way (m)", 15, 0, 1000],
  acArea: ["AC copper (mm²)", 6, 0.5, 500],
  dcRun: ["PV one way (m)", 20, 0, 1000],
  dcArea: ["PV copper (mm²)", 6, 0.5, 500],
  batteryRun: ["Bank one way (m)", 2, 0, 100],
  batteryArea: ["Bank copper (mm²)", 50, 1, 1000],
  drop: ["Drop budget per run (%)", 2, 0.1, 10],
  ampacity: ["Derated AC cable A (0 unknown)", 0, 0, 1000],
  device: ["AC breaker A (0 unknown)", 0, 0, 1000],
  gridStart: ["Grid start hour", 8, 0, 23, true],
  gridHours: ["Grid hours/day", 10, 0, 24, true],
  genHours: ["Generator hours after grid", 4, 0, 24, true],
  tariff: ["Grid ₦/kWh", 0, 0, 5000],
  fuel: ["Generator ₦/kWh", 0, 0, 5000],
  bos: ["Other materials ₦", 0, 0, 1e9],
  labour: ["Installation ₦", 0, 0, 1e9],
  maintenance: ["Annual service ₦", 0, 0, 1e9],
  years: ["Analysis years", 10, 1, 30, true],
  discount: ["Discount (%)", 12, 0, 100],
};
export const loadFields = {
  qty: ["Units", 1, 1, 500, true],
  watts: ["W each", 60, 1, 50000],
  pf: ["Power factor", 0.9, 0.1, 1],
  start: ["Start (0–23)", 18, 0, 23, true],
  hours: ["Hours", 6, 1, 24, true],
  surge: ["Start ×", 1, 1, 15],
};
export function values(schema, input) {
  return Object.fromEntries(
    Object.entries(schema).map(([k, [, , min, max, whole]]) => [
      k,
      amount(input?.[k], min, max, whole),
    ]),
  );
}
const sum = (a) => a.reduce((s, x) => s + x, 0);
export function audit(loads, growth) {
  const hours = Array.from({ length: 24 }, (_, h) => {
    let w = 0,
      va = 0,
      extra = 0;
    for (const l of loads)
      if ((24 + h - l.start) % 24 < l.hours) {
        w += l.qty * l.watts;
        va += (l.qty * l.watts) / l.pf;
        extra = Math.max(extra, ((l.surge - 1) * l.watts) / l.pf);
      }
    const factor = 1 + growth / 100;
    return { w: w * factor, va: va * factor, startVA: (va + extra) * factor };
  });
  const kWh = sum(hours.map((h) => h.w)) / 1000,
    day = sum(hours.slice(6, 18).map((h) => h.w)) / 1000;
  return {
    hours,
    kWh,
    day,
    night: kWh - day,
    peak: Math.max(...hours.map((h) => h.w)),
    va: Math.max(...hours.map((h) => h.va)),
    surge: Math.max(...hours.map((h) => h.startVA)),
  };
}
const shape = Array.from({ length: 24 }, (_, h) =>
  h >= 6 && h < 18 ? Math.sin((Math.PI * (h - 5.5)) / 12) : 0,
);
const weight = sum(shape);
export function simulate(a, p, sun, pv, usable, chargeKW, dischargeKW, maxAC) {
  const efficiency = p.efficiency / 100,
    eta = p.charge / 100;
  let soc = 0;
  const annual = {
    solar: 0,
    direct: 0,
    stored: 0,
    grid: 0,
    generator: 0,
    unmet: 0,
    avoided: 0,
    spill: 0,
    demand: 0,
  };
  const monthly = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].map(
    (days, i) => {
      const m = Object.fromEntries(Object.keys(annual).map((k) => [k, 0]));
      for (let d = 0; d < days; d++)
        for (let h = 0; h < 24; h++) {
          const load = a.hours[h].w / 1000,
            dc = (sun[i] * pv * (1 - p.loss / 100) * shape[h]) / weight;
          const direct = Math.min(load, dc * efficiency, maxAC);
          const surplus = Math.max(0, dc - direct / efficiency);
          const into = Math.min(surplus, (usable - soc) / eta, chargeKW);
          const out = Math.min(
            soc,
            (Math.min(load, maxAC) - direct) / efficiency,
            dischargeKW,
          );
          soc = Math.max(0, Math.min(usable, soc + into * eta - out));
          const time = (h + 24 - p.gridStart) % 24;
          const source =
            time < p.gridHours
              ? "grid"
              : time < p.gridHours + p.genHours
                ? "generator"
                : "unmet";
          m.demand += load;
          m.solar += dc;
          m.direct += direct;
          m.stored += out * efficiency;
          m.spill += surplus - into;
          m[source] += Math.max(0, load - direct - out * efficiency);
          m.avoided +=
            (direct + out * efficiency) *
            (source === "grid"
              ? p.tariff
              : source === "generator"
                ? p.fuel
                : 0);
        }
      for (const k in annual) annual[k] += m[k];
      return m;
    },
  );
  return { monthly, annual };
}
function variant(name, hours, a, p, models, sun) {
  const [panel, inverter, bank] = models.map((m) => m.specs);
  const checks = [];
  const test = (ok, message) =>
    checks.push({ status: ok ? "pass" : "fail", message });
  const review = (message) => checks.push({ status: "review", message });
  const eff = p.efficiency / 100;
  const target =
    Math.max(
      ...a.hours.map((_, h) =>
        sum([...a.hours, ...a.hours].slice(h, h + hours).map((t) => t.w)),
      ),
    ) / 1000;
  const unit = (bank.volts * bank.ah) / 1000,
    dcA = a.peak / eff / bank.minV;
  const packs = Math.max(
    Math.ceil(target / ((eff * unit * p.dod) / 100)),
    Math.ceil(dcA / bank.recommendedA),
  );
  const usable = (packs * unit * p.dod) / 100;
  const chargeA = Math.min(inverter.chargeA, packs * bank.recommendedA);
  const voc = panel.voc * (1 + (panel.vocPct * (p.cold - 25)) / 100);
  const hot = panel.vmp * (1 - p.hot / 100),
    cold = panel.vmp * (1 + p.rise / 100);
  const min = Math.ceil(inverter.mpptMin / hot);
  const max = Math.min(
    Math.ceil(inverter.maxVoc / voc) - 1,
    Math.floor(inverter.mpptMax / cold),
  );
  const need =
    (a.day + a.night / (p.charge / 100)) /
    eff /
    Math.min(...sun) /
    (1 - p.loss / 100);
  const count = Math.ceil((need * 1000) / panel.watts);
  // Equal length strings, one per active tracker. Never silently truncate an oversized request.
  const options = [];
  for (let strings = 1; strings <= inverter.trackers; strings++) {
    const series = Math.max(min, Math.ceil(count / strings));
    if (series <= max && series * strings * panel.watts <= inverter.pvWatts)
      options.push({ series, strings });
  }
  const { series, strings } = options.sort(
    (x, y) => x.series * x.strings - y.series * y.strings,
  )[0] ?? { series: Math.max(count, min), strings: 1 };
  const modules = series * strings,
    pv = (modules * panel.watts) / 1000;
  test(
    a.va <= 20000 && inverter.va <= 20000,
    "Within single-phase 20 kVA study scope",
  );
  test(
    a.peak <= inverter.watts && a.va <= inverter.va,
    "Running watts and VA within rating",
  );
  test(
    a.surge <= (inverter.surgeVA ?? inverter.surgeWatts),
    "Single motor start within nominal surge screen",
  );
  if (inverter.surgeWatts)
    review(
      "Only peak watts are published for " +
        (inverter.surgeSeconds || "an unspecified") +
        " s. Confirm motor starting VA separately.",
    );
  if (models.length > 3)
    review(
      "Additional BOQ lines are priced only. Verify ratings and compatibility independently.",
    );
  test(
    !!options.length,
    "Worst-month target fits tracker voltage and PV wattage limits",
  );
  test(
    series * voc < inverter.maxVoc,
    "Cold open-circuit voltage below maximum",
  );
  test(
    series * hot >= inverter.mpptMin && series * cold <= inverter.mpptMax,
    "Estimated hot and cold operating voltages within MPPT range",
  );
  test(panel.imp <= inverter.inputA, "Operating current per tracker at STC");
  if (panel.rearImp > inverter.inputA)
    review(
      "Bifacial test current exceeds tracker operating current. Check rear gain and clipping.",
    );
  if (inverter.iscA)
    test(
      Math.max(panel.rearIsc || 0, panel.isc) <= inverter.iscA,
      "Published short-circuit current within tracker limit before site corrections",
    );
  else review("Tracker short-circuit rating missing.");
  test(
    bank.bankV === inverter.bankV && packs <= bank.parallel,
    "Battery voltage class and parallel count",
  );
  test(dcA <= packs * bank.maxA, "Continuous battery current within BMS limit");
  if (inverter.dischargeA)
    test(dcA <= inverter.dischargeA, "Inverter discharge limit");
  else review("Confirm inverter discharge limit.");
  if (a.surge / eff / bank.minV > packs * bank.maxA)
    review("Starting current may exceed continuous BMS rating.");
  const fit = (x, y) =>
    Math.floor((1000 * p.roofX + p.gap) / (x + p.gap)) *
    Math.floor((1000 * p.roofY + p.gap) / (y + p.gap));
  const portrait = fit(panel.widthMm, panel.lengthMm),
    landscape = fit(panel.lengthMm, panel.widthMm);
  if (Number.isFinite(portrait))
    test(
      Math.max(portrait, landscape) >= modules,
      "Rectangular clear roof area fits array",
    );
  else review("Panel dimensions missing.");
  const acA = inverter.va / 230;
  const circuit = (length, area, current, volts) =>
    (100 * 2 * 0.0225 * length * current) / area / volts;
  const drops = {
    AC: circuit(p.acRun, p.acArea, acA, 230),
    PV: circuit(p.dcRun, p.dcArea, panel.rearImp || panel.imp, series * hot),
    battery: circuit(
      p.batteryRun,
      p.batteryArea,
      Math.max(dcA, chargeA),
      bank.minV,
    ),
  };
  for (const [key, value] of Object.entries(drops))
    test(value <= p.drop, key + " voltage drop within entered budget");
  if (p.device && p.ampacity)
    test(
      acA <= p.device && p.device <= p.ampacity,
      "AC output current ≤ breaker rating ≤ derated ampacity",
    );
  else review("AC protection or derated cable rating missing.");
  review(
    "Verify temperature and irradiance extremes, surge duration, battery protocol, firmware and charge settings with manufacturers.",
  );
  review(
    "Engineer to verify roof, shading, cable ratings, fault levels, disconnection, isolation, earthing, RCD and surge protection.",
  );
  const lines = models.map((m, i) => ({
    description: m.name,
    quantity: [modules, 1, packs][i] ?? m.quantity,
    unitPrice: m.price?.sell ?? null,
  }));
  for (const [description, unitPrice] of [
    ["Other materials", p.bos],
    ["Installation", p.labour],
  ])
    if (unitPrice) lines.push({ description, quantity: 1, unitPrice });
  const total = lines.every((l) => l.unitPrice != null)
    ? sum(lines.map((l) => l.unitPrice * l.quantity))
    : null;
  const blocked = checks.some((c) => c.status === "fail");
  const energy = blocked
    ? null
    : simulate(
        a,
        p,
        sun,
        pv,
        usable,
        (chargeA * bank.volts) / 1000,
        (Math.min(inverter.dischargeA ?? Infinity, bank.maxA * packs) *
          bank.minV) /
          1000,
        inverter.watts / 1000,
      );
  if (energy?.annual.unmet > 0.01)
    review(
      "Schedule leaves unmet demand. Verify outages and generator availability.",
    );
  const net = energy ? energy.annual.avoided - p.maintenance : null;
  const financial =
    energy &&
    total != null &&
    (!p.gridHours || p.tariff) &&
    (!p.genHours || p.fuel)
      ? {
          net,
          payback: net > 0 ? total / net : null,
          npv:
            sum(
              Array.from(
                { length: p.years },
                (_, i) => net / (1 + p.discount / 100) ** (i + 1),
              ),
            ) - total,
          roi: (100 * (net * p.years - total)) / total,
        }
      : null;
  return {
    name,
    hours,
    a,
    checks,
    blocked,
    energy,
    financial,
    lines,
    total,
    metrics: {
      modules,
      series,
      strings,
      pv,
      packs,
      usable,
      target,
      chargeA,
      dcA,
      acA,
      coldVoc: series * voc,
      hotVmp: series * hot,
      coldVmp: series * cold,
      portrait,
      landscape,
    },
    drops,
  };
}
export function design(input, library, resource) {
  const p = values(parameters, input?.p);
  check(
    p.gridHours + p.genHours <= 24,
    "Grid and generator hours cannot exceed 24.",
  );
  check(
    Array.isArray(input.loads) &&
      input.loads.length &&
      input.loads.length <= 80,
    "Enter 1–80 loads.",
  );
  const loads = input.loads.map((l) => ({
    ...values(loadFields, l),
    name: label(l.name),
    essential: l.essential === true,
  }));
  check(
    loads.some((l) => l.essential),
    "Mark at least one essential load.",
  );
  const models = ["module", "inverter", "battery"].map((kind) => {
    const m = library.find(
      (row) =>
        row.kind === kind &&
        row.key === input[kind] &&
        row.ready &&
        !row.retired,
    );
    check(m, "Select an active " + kind + " with complete ratings.");
    return m;
  });
  const extras = input.extras ?? [];
  check(
    Array.isArray(extras) && extras.length <= 30,
    "Enter up to 30 additional BOQ lines.",
  );
  for (const item of extras) {
    const model = library.find((m) => !m.retired && m.key === item?.key);
    check(
      model && !models.some((m) => m.key === model.key),
      "Select distinct active BOQ items.",
    );
    models.push({ ...model, quantity: amount(item.quantity, 1, 10000, true) });
  }
  const isMonthly =
    Array.isArray(resource.monthlyData) &&
    resource.monthlyData.length === 12 &&
    Array.from(resource.monthlyData).every(
      (x) => Number.isFinite(x) && x > 0 && x <= 12,
    );
  const sun = isMonthly
    ? resource.monthlyData
    : Array(12).fill(amount(resource.worstMonth, 0.1, 12));
  const all = audit(loads, p.growth);
  const options = [
    variant(
      "Essential",
      p.backup,
      audit(
        loads.filter((l) => l.essential),
        p.growth,
      ),
      p,
      models,
      sun,
    ),
    variant("Balanced", p.backup, all, p, models, sun),
    variant("Extended", Math.min(24, 2 * p.backup), all, p, models, sun),
  ];
  return {
    version: 1,
    models,
    options,
    sun,
    source: isMonthly ? resource.source : "flat worst-month fallback",
    input: {
      name: label(input.name),
      state: label(input.state, 60),
      lga: input.lga?.trim() ? label(input.lga, 80) : "",
      loads,
      p,
      extras: models.slice(3).map(({ key, quantity }) => ({ key, quantity })),
      module: models[0].key,
      inverter: models[1].key,
      battery: models[2].key,
    },
  };
}
