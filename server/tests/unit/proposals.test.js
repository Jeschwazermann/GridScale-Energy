import { it, expect } from "vitest";
import {
  proposalOption,
  proposalExpiry,
  publicProposal,
} from "../../services/proposals.js";
it("recomputes prices in kobo and strips private fields", () => {
  const option = proposalOption("Plus", [
    {
      description: "Panel",
      quantity: 2,
      unitPrice: 100,
      cost: 80,
      owner_id: "private",
    },
  ]);
  expect(option).toEqual({
    name: "Plus",
    subtotal: 200,
    vat: 15,
    total: 215,
    items: [{ description: "Panel", quantity: 2, unitPrice: 100 }],
  });
  const out = publicProposal({
    token_hash: "private",
    snapshot: { customer_id: "private", notes: "Terms" },
    options: [option],
  });
  expect(JSON.stringify(out)).not.toContain("private");
  expect(out.notes).toBe("Terms");
});
it("rejects malformed offers and past expiry, caps validity in Lagos time", () => {
  for (const quantity of [0, -1, 1.5])
    expect(() =>
      proposalOption("X", [{ description: "X", unitPrice: 1, quantity }]),
    ).toThrow();
  expect(proposalExpiry("2026-01-01", Date.parse("2026-01-01"))).toBe(
    "2026-01-01T22:59:59.999Z",
  );
  expect(() =>
    proposalExpiry("2026-01-01", Date.parse("2026-01-02")),
  ).toThrow();
  expect(proposalExpiry(null, 0)).toBe("1970-01-31T00:00:00.000Z");
});
