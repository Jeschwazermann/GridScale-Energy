import { it, expect } from "vitest";
import { design, parameters, audit } from "../../services/design.js";
import { seed, catalogue, validateModel } from "../../services/equipment.js";
import { definition, documentPdf } from "../../services/designPdf.js";
const priced = seed
  .filter((m) => m.ready)
  .map((m) => ({ ...m, price: { sell: 500000, cost: 347891 } }));
const params = Object.fromEntries(
  Object.entries(parameters).map(([k, v]) => [k, v[1]]),
);
const input = {
  name: "Audit",
  state: "Lagos",
  p: { ...params, tariff: 200, fuel: 600 },
  loads: [
    {
      name: "Fan",
      start: 22,
      hours: 8,
      pf: 0.8,
      qty: 2,
      watts: 100,
      surge: 3,
      essential: true,
    },
    {
      name: "PC",
      start: 8,
      hours: 6,
      pf: 1,
      qty: 2,
      watts: 150,
      surge: 1,
      essential: false,
    },
  ],
  ...Object.fromEntries(
    ["module", "battery", "inverter"].map((kind) => [
      kind,
      priced.find((m) => m.kind === kind).key,
    ]),
  ),
};
const study = (changes = {}, models = priced) =>
  design({ ...input, ...changes }, models, {
    source: "lga",
    monthlyData: Array(12).fill(4),
    worstMonth: 3.8,
  });
it("validates sources, reference status, price ages and revision isolation", () => {
  expect(new Set(seed.map((m) => m.key)).size).toBe(183);
  expect(priced).toHaveLength(23);
  for (const m of priced) expect(validateModel(m).kind).toBe(m.kind);
  expect(() => study({ battery: seed[0].key })).toThrow();
  const m = priced.find((m) => m.market);
  const rows = catalogue(
    [{ id: "1", model_key: m.key, data: { price: { sell: 200 } } }],
    Date.parse("2027-02-01"),
  );
  expect(rows.find((x) => x.key === m.key)).toMatchObject({
    stale: true,
    price: { sell: 200 },
  });
  expect(seed.find((x) => x.key === m.key).price).toBeUndefined();
  expect(() =>
    validateModel({ ...m, source: "javascript:alert(1)" }),
  ).toThrow();
});
it("wraps loads across midnight and starts a single motor", () => {
  const a = audit(input.loads, 0);
  expect(a.night).toBeCloseTo(1.6);
  expect(a.day).toBe(1.8);
  expect(a.surge).toBe(500);
});
it("conserves delivered energy, sizes to worst window and gives no credit for outages", () => {
  const results = study().options;
  expect(results[0].a.kWh).toBeLessThan(results[1].a.kWh);
  expect(results[2].metrics.target).toBeGreaterThanOrEqual(
    results[1].metrics.target,
  );
  for (const o of results) {
    expect(o.blocked).toBe(false);
    const e = o.energy.annual;
    expect(e.demand).toBeCloseTo(o.a.kWh * 365);
    expect(e.direct + e.stored + e.grid + e.generator + e.unmet).toBeCloseTo(
      e.demand,
    );
    if (o.name === "Essential") expect(o.financial.net).toBe(0);
    else expect(o.financial.net).toBeGreaterThan(0);
  }
  const off = study({ p: { ...params, gridHours: 0, genHours: 0 } }).options[0]
    .energy.annual;
  expect(off.avoided).toBe(0);
  expect(off.unmet).toBeGreaterThan(0);
});
it("blocks overload and invalid schedules, avoids fictional prices and missing sunlight", () => {
  const x = study({ loads: [{ ...input.loads[0], watts: 25000 }] }).options[1];
  expect(x.blocked).toBe(true);
  expect(x.energy).toBeNull();
  expect(() => study({ p: { ...params, gridHours: 24 } })).toThrow();
  const draft = design(input, seed, {
    monthlyData: Array(12).fill(-999),
    worstMonth: 3.8,
  });
  expect(draft.sun[0]).toBe(3.8);
  expect(draft.options[0].total).toBeNull();
  expect(() => definition({ snapshot: draft }, 0, "proposal")).toThrow();
});
it("renders all four draft files without private costs", async () => {
  const row = { id: "test", snapshot: study(), created_at: new Date() };
  for (const type of ["proposal", "boq", "worksheet", "report"]) {
    expect(JSON.stringify(definition(row, 1, type))).not.toContain("347891");
    const pdf = await documentPdf(row, 1, type);
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
  }
}, 20000);

it("uses locked prices on additional items without counting them as compatible", () => {
  const part = { ...seed[0], price: { sell: 2000 } };
  const snapshot = study(
    { extras: [{ key: part.key, quantity: 4, unitPrice: 1 }] },
    [...priced, part],
  );
  expect(snapshot.options[0].lines.at(-1)).toMatchObject({
    unitPrice: 2000,
    quantity: 4,
  });
  expect(
    snapshot.options[0].checks.some((c) => c.message.includes("priced only")),
  ).toBe(true);
});
it("marks the capped legacy estimate as outside the standard range", async () => {
  const { sizeSystem } = await import("../../services/sizingService.js");
  expect(sizeSystem(55, { peakLoadKw: 25 }).inverter.exceedsRange).toBe(true);
});
