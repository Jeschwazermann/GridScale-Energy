import { afterEach, expect, it, vi } from "vitest";
import {
  application,
  review,
  checks,
  isReviewer,
} from "../../services/verification.js";

const details = {
  business: "Solar",
  technician: "Ada",
  address: "Address",
  credential: "Sample",
  expires: "2029-01-01",
  phone: "+2348012345678",
  phone1: "08012345679",
  phone2: "08012345670",
  reference1: "One",
  reference2: "Two",
  consent: true,
  state: "Lagos",
  lga: "Ikeja",
};
afterEach(() => vi.unstubAllEnvs());
it("requires distinct contacts, consent and current credentials", () => {
  const apply = (patch) =>
    application({ ...details, ...patch }, Date.parse("2027-01-01"));
  expect(apply({ verification: "approved" })).not.toHaveProperty(
    "verification",
  );
  expect(apply({}).phone).toBe("08012345678");
  for (const patch of [
    { phone1: "08012345678" },
    { consent: false },
    { expires: "2026-02-01" },
    { registered: true },
  ])
    expect(() => apply(patch)).toThrow();
});
it("requires the full checklist before approval and limits reviewer IDs", () => {
  vi.stubEnv("VERIFICATION_ADMIN_IDS", "admin1, admin2");
  expect(isReviewer("admin")).toBe(false);
  expect(isReviewer("admin2")).toBe(true);
  const payload = { decision: "approved", notes: "Checked" };
  expect(() => review(payload)).toThrow();
  expect(review({ ...payload, confirmed: checks }).p_decision).toBe("approved");
});
