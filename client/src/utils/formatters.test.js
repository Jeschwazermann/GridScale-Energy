import { it, expect } from "vitest";
import {
  formatNaira,
  formatDate,
  formatEnergy,
  formatCapacity,
  formatPercent,
} from "./formatters";

it("distinguishes missing values from zero", () => {
  expect(formatNaira(null)).toBe("—");
  expect(formatNaira(0)).toBe("₦0");
  expect(formatEnergy("")).toBe("—");
  expect(formatDate("invalid")).toBe("—");
});

it("formats Nigerian prices and engineering units", () => {
  expect(formatNaira(1250000, { compact: true })).toBe("₦1.3M");
  expect(formatNaira(1250000)).toBe("₦1,250,000");
  expect(formatEnergy("1234.567")).toBe("1,234.57 kWh");
  expect(formatCapacity(6.5)).toBe("6.5 kWp");
  expect(formatPercent(7.5)).toBe("7.5%");
});

it("uses the Lagos calendar day for timestamps", () => {
  expect(formatDate("2026-12-31T23:30:00Z")).toBe("1 Jan 2027");
});
