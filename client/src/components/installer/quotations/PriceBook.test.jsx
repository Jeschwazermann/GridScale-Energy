import { it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PriceBook from "./PriceBook";
import { saveCatalogue } from "../../../services/installerApi";

vi.mock("../../../services/installerApi", () => ({
  loadCatalogue: async () => [
    { sku: "PV", description: "Panel", cost: 80, price: 100 },
  ],
  saveCatalogue: vi.fn(),
  deleteEquipment: vi.fn(),
}));
afterEach(cleanup);

it("passes only description and selling price to the quotation", async () => {
  const add = vi.fn();
  render(<PriceBook onAdd={add} />);
  fireEvent.click(screen.getByText("My equipment catalogue"));
  fireEvent.click(await screen.findByText(/Add ·/));
  expect(add.mock.calls).toEqual([["Panel", 100]]);
});
it("previews CSV replacements before writing", async () => {
  render(<PriceBook onAdd={vi.fn()} />);
  fireEvent.click(screen.getByText("My equipment catalogue"));
  const file = {
    size: 100,
    text: async () => 'sku,description,cost,price\npv,"Panel, 550Wp",90,120',
  };
  fireEvent.change(await screen.findByLabelText("Equipment CSV"), {
    target: { files: [file] },
  });
  const confirm = await screen.findByText(/replace 1 existing/);
  expect(saveCatalogue).not.toHaveBeenCalled();
  fireEvent.click(confirm);
  await screen.findByText("Saved to catalogue.");
  expect(saveCatalogue).toHaveBeenCalledWith([
    { sku: "pv", description: "Panel, 550Wp", cost: "90", price: "120" },
  ]);
});
