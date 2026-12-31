import { it, expect } from "vitest";
import { billOfQuantities } from "./quantities";
const sizing = {
  inverter: { sizeKva: 5 },
  panels: { count: 8, unitWp: 550 },
  battery: { units: 2, kwhPerUnit: 5.12 },
};
it("prices only unambiguous descriptions and keeps supplier data private", () => {
  const panel = { description: "550 Wp Solar Panel", price: 100, cost: 80 };
  const lines = billOfQuantities(sizing, [panel]);
  expect(lines[1]).toEqual({
    description: "550Wp Solar Panel",
    quantity: 8,
    unitPrice: 100,
  });
  expect(lines[2]).toEqual({
    description: "5.12kWh Battery",
    quantity: 2,
    unitPrice: 0,
  });
  expect(billOfQuantities(sizing, [panel, panel])[1].unitPrice).toBe(0);
  expect(() => billOfQuantities({})).toThrow();
});
