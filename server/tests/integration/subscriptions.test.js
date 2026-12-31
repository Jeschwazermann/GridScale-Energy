import { afterEach, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { requireWriteAccess } from "../../middleware/workspaceAccess.js";
import { workspaceStatus } from "../../services/workspace.js";
import {
  classifyCharge,
  subscriptionEvent,
  renewalStatus,
} from "../../services/subscriptions.js";
import { remindTrial, settle } from "../../services/fulfilment.js";
const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("../../lib/supabase.js", () => ({ supabaseAdmin: db }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
const app = express()
  .use((req, res, next) => {
    req.user = { id: "me", email_confirmed_at: "2026-01-01" };
    next();
  }, requireWriteAccess)
  .use((req, res) => res.sendStatus(204));
const query = (data) => ({
  data,
  eq() {
    return this;
  },
  select() {
    return this;
  },
  single() {
    return this;
  },
  not() {
    return this;
  },
  maybeSingle() {
    return this;
  },
  order() {
    return this;
  },
  limit() {
    return this;
  },
  upsert: vi.fn(() => ({})),
  update: vi.fn().mockReturnThis(),
});
it("preserves reads after expiry and restores edits for paid, extended and complimentary workspaces", async () => {
  const row = {
    trial_started_at: "2025-01-01",
    verification: "approved",
    verified_until: "2099-01-01",
  };
  db.from.mockReturnValue(query(row));
  await request(app).get("/").expect(204);
  expect(db.from).not.toHaveBeenCalled();
  for (const method of ["post", "put", "patch", "delete"])
    await request(app)[method]("/").expect(402);
  row.trial_extended_until = "2099-01-01";
  await request(app).post("/").expect(204);
  expect(workspaceStatus(row)).toMatchObject({
    plan: "trial",
    canClaim: false,
  });
  row.plan = "team";
  await request(app).post("/").expect(402);
  row.complimentary_until = "2099-01-01";
  expect(workspaceStatus(row)).toMatchObject({
    plan: "complimentary",
    seats: 1,
    canClaim: false,
  });
  await request(app).post("/").expect(204);
  row.paid_until = "2099-02-01";
  expect(workspaceStatus(row)).toMatchObject({ plan: "team", canClaim: true });
  await request(app).post("/").expect(204);
});
it("rejects cross-environment payments and blocks test plan activation by default", async () => {
  vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_mock");
  vi.stubEnv("ALLOW_TEST_SUBSCRIPTIONS", "");
  await expect(classifyCharge({}, { domain: "live" })).rejects.toMatchObject({
    statusCode: 409,
  });
  await expect(
    classifyCharge({ workspace_id: "me" }, { domain: "test" }),
  ).rejects.toMatchObject({ statusCode: 503 });
  expect(db.from).not.toHaveBeenCalled();
});
it("classifies verified live renewals before the existing idempotent settlement", async () => {
  vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_live_mock");
  vi.stubEnv("ALLOW_LIVE_PAYMENTS", "true");
  const tx = {
    domain: "live",
    status: "success",
    customer: { customer_code: "cus", email: "me@example.org" },
    amount: 300000,
    plan: "plan",
    currency: "NGN",
    reference: "renewal",
    paid_at: "2026-12-24",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ status: true, data: tx }),
    })),
  );
  const modes = query(null);
  db.from
    .mockReturnValueOnce(query(null))
    .mockReturnValueOnce(
      query({
        reference: "first",
        workspace_id: "me",
        product: "solo",
        email: tx.customer.email,
        plan_code: "plan",
        customer_code: "cus",
        amount: 300000,
      }),
    )
    .mockReturnValueOnce(modes);
  db.rpc.mockResolvedValue({ data: true });
  expect(await settle("renewal", true)).toBe("solo");
  expect(modes.upsert).toHaveBeenCalledWith(
    { mode: "live", reference: "renewal", workspace_id: "me" },
    expect.anything(),
  );
  expect(db.rpc).toHaveBeenCalledWith(
    "gs_settle",
    expect.objectContaining({ p_order: "first", p_reference: "renewal" }),
  );
});
it("records cancellation without revoking paid time and ignores recovered failures", async () => {
  vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_fake");
  const q = query(null);
  db.from.mockReturnValue(q);
  await subscriptionEvent("subscription.not_renew", {
    subscription_code: "SUB_1",
    plan: { plan_code: "plan" },
    customer: { customer_code: "cus" },
  });
  expect(q.upsert).toHaveBeenCalledWith(
    expect.objectContaining({
      kind: "non_renewing",
      subscription_code: "SUB_1",
    }),
    expect.anything(),
  );
  expect(q.update).not.toHaveBeenCalled();
  const order = query({
    customer_code: "cus",
    plan_code: "plan",
    paid_at: "2026-01-01",
    gs_charges: [{ paid_at: "2026-02-01" }],
  });
  db.from
    .mockReturnValueOnce(order)
    .mockReturnValueOnce(
      query([{ kind: "failed", occurred_at: "2026-01-31" }]),
    );
  expect(await renewalStatus("me")).toBeNull();
});
it("uses a stable reminder key and records acceptance only after a successful send", async () => {
  db.rpc.mockResolvedValue({
    data: {
      workspace_id: "me",
      expires_at: "2027-01-01",
      days: 3,
      email: "me@example.org",
    },
  });
  const q = query(null);
  db.from.mockReturnValue(q);
  const send = vi
    .fn()
    .mockResolvedValueOnce({ ok: false })
    .mockResolvedValueOnce({ ok: true });
  vi.stubGlobal("fetch", send);
  await expect(remindTrial()).rejects.toThrow();
  expect(q.update).not.toHaveBeenCalled();
  await remindTrial();
  expect(q.update).toHaveBeenCalledOnce();
  expect(send.mock.calls.map((c) => c[1].headers["Idempotency-Key"])).toEqual([
    "trial-me-1798761600000-3",
    "trial-me-1798761600000-3",
  ]);
});
