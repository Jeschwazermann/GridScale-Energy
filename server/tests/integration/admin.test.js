import { afterEach, beforeEach, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { createHmac } from "node:crypto";
import admin from "../../routes/admin.js";
import billing from "../../routes/billing.js";
import { settle } from "../../services/fulfilment.js";

const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("../../lib/supabase.js", () => ({ supabaseAdmin: db }));
vi.mock("../../middleware/authMiddleware.js", () => ({
  requireAuth(req, res, next) {
    req.user = {
      id: "operator",
      email_confirmed_at: req.headers.unconfirmed ? null : "2026-01-01",
    };
    next();
  },
}));
const app = express()
  .use(
    express.json({
      verify(req, res, body) {
        req.rawBody = body;
      },
    }),
  )
  .use("/admin", admin)
  .use("/billing", billing)
  .use((err, req, res, next) => res.sendStatus(err.statusCode || 500));
const id = "00000000-0000-0000-0000-000000000001";
let query;
beforeEach(() => {
  vi.stubEnv("PLATFORM_ADMIN_IDS", "owner, operator");
  vi.stubEnv("VERIFICATION_ADMIN_IDS", "reviewer");
  vi.stubEnv("BILLING_ENABLED", "true");
  vi.stubEnv("CLIENT_URL", "https://example.org");
  vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_example");
  vi.stubEnv("PAYSTACK_WEBHOOK_SECRET", "");
  query = {};
  for (const key of [
    "eq",
    "is",
    "gt",
    "select",
    "or",
    "update",
    "upsert",
    "order",
    "limit",
    "not",
    "in",
    "range",
    "maybeSingle",
  ])
    query[key] = vi.fn().mockReturnThis();
  db.from.mockReturnValue(query);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("denies unconfirmed accounts and reviewers without platform access", async () => {
  await request(app).get("/admin").set("unconfirmed", "yes").expect(403);
  vi.stubEnv("PLATFORM_ADMIN_IDS", "");
  vi.stubEnv("VERIFICATION_ADMIN_IDS", "operator");
  await request(app).get("/admin").expect(403);
  await request(app)
    .post("/admin/records")
    .send({ section: "customers" })
    .expect(403);
  await request(app)
    .post("/admin/complaints/" + id + "/resolve")
    .expect(403);
  expect(db.rpc).not.toHaveBeenCalled();
  expect(db.from).not.toHaveBeenCalled();
});
it("computes monthly plan value in kobo and keeps reviewer access separate", async () => {
  db.rpc.mockResolvedValue({
    data: { plans: { solo: 4, team: 1, liveSolo: 2, liveTeam: 1 } },
  });
  const result = await request(app).get("/admin").expect(200);
  expect(result.body).toMatchObject({ reviewer: false, mrr: 1600000 });
  expect(result.headers["cache-control"]).toContain("no-store");
});
it("bounds history by customer and page without exposing assessment or payment secrets", async () => {
  query.data = Array(26).fill({ reference: "safe" });
  await request(app)
    .post("/admin/records")
    .send({ section: "gs_orders" })
    .expect(400);
  await request(app)
    .post("/admin/records")
    .send({ section: "transactions", page: -1 })
    .expect(400);
  const result = await request(app)
    .post("/admin/records")
    .send({ section: "transactions", page: 1, consumer: id })
    .expect(200);
  expect(query.select).toHaveBeenCalledWith(
    "reference,amount,occurred_at,email,product,status,renewal,mode",
  );
  expect(query.eq).toHaveBeenCalledWith("consumer_id", id);
  expect(query.range).toHaveBeenCalledWith(25, 50);
  expect(result.body.rows).toHaveLength(25);
  expect(result.body.more).toBe(true);
});
it("derives the resolver from the session and prevents self-resolution or double closes", async () => {
  const submit = () =>
    request(app)
      .post("/admin/complaints/" + id + "/resolve")
      .send({ resolution: " Followed up ", resolved_by: "spoof" });
  query.data = { id };
  await submit().expect(204);
  expect(query.update).toHaveBeenCalledWith(
    expect.objectContaining({
      resolution: "Followed up",
      resolved_by: "operator",
    }),
  );
  expect(query.is).toHaveBeenCalledWith("resolved_at", null);
  expect(query.or).toHaveBeenCalledWith(
    "workspace_id.is.null,workspace_id.neq.operator",
  );
  query.data = null;
  await submit().expect(409);
});
it("checks a private link and ignores caller-supplied email and installer IDs", async () => {
  const token = "a".repeat(64);
  const send = () =>
    request(app).post("/billing/support").send({
      token,
      email: "other",
      workspace_id: "other",
      subject: "report/123",
      message: "The report was missing",
    });
  query.data = null;
  await send().expect(410);
  expect(db.rpc).not.toHaveBeenCalled();
  query.data = { email: "buyer@example.org" };
  db.rpc
    .mockResolvedValueOnce({ data: true })
    .mockResolvedValueOnce({ data: false });
  await send().expect(201);
  expect(db.rpc).toHaveBeenCalledWith("gs_file_complaint", {
    p_email: query.data.email,
    p_subject: "report/123",
    p_message: "The report was missing",
  });
  await send().expect(409);
});
it("only records signed invoice failures and deduplicates by invoice code", async () => {
  const payload = {
    event: "invoice.payment_failed",
    data: {
      invoice_code: "INV_example",
      amount: 300000,
      currency: "NGN",
      subscription: { plan: { plan_code: "PLN_secret" } },
      customer: { customer_code: "CUS_private" },
    },
  };
  const sign = createHmac("sha512", "sk_test_example")
    .update(JSON.stringify(payload))
    .digest("hex");
  const send = (sig) =>
    request(app)
      .post("/billing/webhook")
      .set("x-paystack-signature", sig)
      .send(payload);
  await send("invalid").expect(401);
  expect(db.from).not.toHaveBeenCalled();
  query.data = { reference: "original" };
  await send(sign).expect(200);
  await send(sign).expect(200);
  expect(query.upsert).toHaveBeenCalledWith(
    {
      kind: "invoice",
      reference: "INV_example",
      amount: 300000,
      subscription_order: "original",
    },
    { onConflict: "reference", ignoreDuplicates: true },
  );
  expect(db.rpc).not.toHaveBeenCalled();
});
it("distinguishes verified checkout failures from pending or unrelated payments", async () => {
  const row = {
    reference: "gs-sample",
    product: "report",
    amount: 150000,
    email: "buyer@example.org",
  };
  query.data = row;
  const tx = {
    reference: row.reference,
    amount: row.amount,
    customer: { email: row.email },
    currency: "NGN",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ status: true, data: tx }),
    })),
  );
  for (const status of ["pending", "abandoned", "failed"]) {
    tx.status = status;
    if (status === "failed") tx.amount = 1;
    await expect(settle(row.reference)).rejects.toMatchObject({
      statusCode: 409,
    });
  }
  expect(query.upsert).not.toHaveBeenCalled();
  tx.amount = row.amount;
  await expect(settle(row.reference)).rejects.toMatchObject({
    statusCode: 409,
  });
  expect(query.upsert).toHaveBeenCalledWith(
    { kind: "checkout", reference: row.reference },
    expect.objectContaining({ ignoreDuplicates: true }),
  );
  expect(db.rpc).not.toHaveBeenCalled();
});

it("binds grants to the administrator and limits trial extensions", async () => {
  const give = (days) =>
    request(app)
      .post("/admin/access/" + id)
      .send({
        kind: "trial",
        days,
        reason: "Support request",
        actor: "spoofed",
      });
  await give(31).expect(400);
  db.rpc.mockResolvedValue({ data: "2027-01-01" });
  await give(10).expect(200);
  expect(db.rpc).toHaveBeenCalledWith(
    "gs_grant_access",
    expect.objectContaining({ p_actor: "operator", p_owner: id, p_days: 10 }),
  );
});
