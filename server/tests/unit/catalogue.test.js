import { expect, it } from "vitest";
import { catalogueRows } from "../../services/catalogue.js";
const item = {
  sku: "pv-1",
  description: "550Wp",
  cost: "90000.25",
  price: "110000",
};
it("normalises SKU and binds the authenticated owner", () => {
  expect(catalogueRows([{ ...item, owner_id: "other" }], "me")).toEqual([
    { ...item, sku: "PV-1", cost: 90000.25, price: 110000, owner_id: "me" },
  ]);
});
it("rejects the whole batch for duplicates or invalid prices", () => {
  for (const change of [
    { sku: "PV-1" },
    { sku: "B", cost: -1 },
    { sku: "C", price: "1.223" },
    { sku: "D", price: null },
  ])
    expect(() => catalogueRows([item, { ...item, ...change }], "me")).toThrow(
      /row 2/,
    );
});
