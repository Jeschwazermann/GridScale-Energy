import { it, expect, vi, afterEach } from "vitest";
import request from "supertest";
import express from "express";
import billing from "../../routes/billing.js";
const { links, mail } = vi.hoisted(() => ({ links: new Map(), mail: vi.fn() }));
vi.mock("../../lib/supabase.js", () => ({
  supabaseAdmin: {
    from: () => ({
      select() {
        return this;
      },
      eq(_, address) {
        this.address = address;
        return this;
      },
      gt(_, cutoff) {
        this.cutoff = cutoff;
        return this;
      },
      order() {
        return this;
      },
      limit() {
        const created_at = links.get(this.address);
        return { data: created_at > this.cutoff ? [{ created_at }] : [] };
      },
      insert(row) {
        links.set(row.email, new Date().toISOString());
        return { data: null };
      },
    }),
  },
}));
vi.mock("../../services/fulfilment.js", () => ({ read: (q) => q.data, mail }));
afterEach(() => {
  vi.unstubAllEnvs();
  links.clear();
  mail.mockReset();
});
it("limits normalized report emails for five minutes and returns remaining time", async () => {
  for (const key of [
    "BILLING_ENABLED",
    "CLIENT_URL",
    "PAYSTACK_SECRET_KEY",
    "RESEND_API_KEY",
    "REPORT_FROM",
  ])
    vi.stubEnv(key, "true");
  const app = express().use(express.json()).use(billing);
  const send = (email) => request(app).post("/reports/request").send({ email });
  const address = "buyer@example.org";
  await send(address).expect(202);
  const duplicate = await send(address.toUpperCase()).expect(429);
  expect(duplicate.body.retryAfter).toBeGreaterThan(295);
  expect(duplicate.headers["retry-after"]).toBe(
    String(duplicate.body.retryAfter),
  );
  links.set(address, new Date(Date.now() - 240000).toISOString());
  await send(address).expect(429);
  expect(mail).toHaveBeenCalledTimes(1);
  links.set(address, new Date(Date.now() - 300001).toISOString());
  await send(address).expect(202);
  expect(mail).toHaveBeenCalledTimes(2);
});
