import { it, expect } from "vitest";
import { workspaceStatus, leadPreview } from "../../services/workspace.js";
it("ends trial exactly after fourteen days and requires payment and verification", () => {
  const row = {
    trial_started_at: "2026-01-01",
    verification: "approved",
    verified_until: "2026-02-01",
  };
  const status = (day, changes) =>
    workspaceStatus({ ...row, ...changes }, Date.parse(day));
  expect(status("2026-01-14")).toMatchObject({
    plan: "trial",
    canClaim: false,
  });
  expect(status("2026-01-15").plan).toBe("inactive");
  Object.assign(row, { plan: "team", paid_until: "2026-03-01" });
  expect(status("2026-01-16")).toMatchObject({ seats: 3, canClaim: true });
  expect(status("2026-02-01").canClaim).toBe(false);
  expect(status("2026-01-16", { verification: "suspended" }).canClaim).toBe(
    false,
  );
});
it("hides contact and nested assessment information before claiming", () => {
  const lead = {
    id: 1,
    name: "Private",
    phone: "123",
    calculator_inputs: { email: "private" },
  };
  expect(JSON.stringify(leadPreview(lead))).not.toMatch(/private|123/i);
});
