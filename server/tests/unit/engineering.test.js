import { it, expect } from "vitest";
import { calculateScenario, catalogue } from "../../services/engineering.js";
it("calculates each example", () => {
  for (const { id, fields } of catalogue) {
    const { results } = calculateScenario(
      id,
      fields.map((f) => f[1]),
    );
    expect(Object.values(results).every(Number.isFinite)).toBe(true);
  }
});
it("rounds up modules and storage and applies margin rather than markup", () => {
  expect(calculateScenario("pv", [12, 4.5, 75, 550, 2]).results.Panels).toBe(7);
  expect(
    calculateScenario("battery", [1.5, 6, 5.12, 80, 92]).results.Batteries,
  ).toBe(3);
  expect(
    calculateScenario("pricing", [800, 0, 0, 0, 20]).results[
      "Selling price (₦)"
    ],
  ).toBe(1000);
});
it("rejects invalid scenarios", () => {
  for (const [tool, args] of [
    ["constructor", []],
    ["investment", [1, 1, 0, 1.2]],
    ["hybrid", [12, 80, 40, 10, 10, 1]],
    ["pv", [1, 0, 1, 1, 1]],
  ])
    expect(() => calculateScenario(tool, args)).toThrow(RangeError);
});
