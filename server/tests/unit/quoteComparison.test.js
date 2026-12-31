import { expect, it } from "vitest";
import {
  anonymousBrief,
  validateOffer,
} from "../../services/quoteComparison.js";
import { verifyCharge, prices } from "../../services/payments.js";

it("only exposes numeric sizing and load information", () => {
  const brief = anonymousBrief({
    inputs: {
      appliances: [{ name: "Buyer name", power: 13, hours: 8, units: 1 }],
      email: "private",
    },
    result: { energy: { dailyKWh: 4, peakLoadKw: 1 } },
    sizing: { panels: { totalKwp: 2 }, battery: { totalKwh: 4 } },
  });
  expect(brief).toEqual({
    dailyKWh: 4,
    peakKW: 1,
    pvKWp: 2,
    batteryKWh: 4,
    loads: [{ power: 13, hours: 8, units: 1 }],
  });
});
it("validates all-in pricing and omits private quote data", () => {
  const offer = {
    price: 5000000,
    installation: 500000,
    solarKwp: 5,
    batteryKwh: 10,
    inverterKva: 5,
    backupHours: 5,
    warrantyMonths: 12,
    leadDays: 10,
    equipment: "5 kVA inverter",
    exclusions: "None",
  };
  expect(validateOffer({ ...offer, cost: 1000 })).toEqual(offer);
  for (const changes of [
    { price: 1000 },
    { equipment: "Call 08000000000" },
    { leadDays: 0.5 },
    { solarKwp: 0 },
    { exclusions: "" },
  ])
    expect(() => validateOffer({ ...offer, ...changes })).toThrow();
});
it("only accepts the exact one-time comparison charge", () => {
  const order = {
    product: "comparison",
    reference: "cmp-123",
    email: "person@example.org",
    amount: prices.comparison,
  };
  const tx = {
    status: "success",
    currency: "NGN",
    reference: order.reference,
    amount: 100000,
    paid_at: "2026-12-22",
    customer: { email: order.email, customer_code: "CUS_TEST" },
  };
  expect(() => verifyCharge(order, tx, tx.reference)).not.toThrow();
  for (const change of [
    { amount: 150000 },
    { plan: "PLN" },
    { currency: "USD" },
    { status: "pending" },
    { reference: "different" },
  ])
    expect(() =>
      verifyCharge(order, { ...tx, ...change }, tx.reference),
    ).toThrow();
});
