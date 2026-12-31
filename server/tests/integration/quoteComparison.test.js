import { afterEach, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import comparisons from "../../routes/comparisons.js";
import { settle } from "../../services/fulfilment.js";
const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("../../lib/supabase.js", () => ({ supabaseAdmin: db }));
const link = async () => ({ email: "buyer@example.org", token_hash: "hash" });
const app = express().use(express.json()).use(comparisons(link));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("does not initiate payments or share details on ineligible requests", async () => {
  vi.stubEnv("COMPARISONS_ENABLED", "true");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  db.from.mockReturnValue({
    select() {
      return this;
    },
    eq() {
      return this;
    },
    maybeSingle() {
      return { data: { id: "owner" } };
    },
  });
  db.rpc.mockResolvedValue({ data: null });
  await request(app)
    .post("/customer")
    .send({ action: "select", id: "one", selection: "offer" })
    .expect(400);
  expect(db.rpc).not.toHaveBeenCalled();
  await request(app)
    .post("/customer")
    .send({ action: "checkout", id: "one", consumer_id: "wrong" })
    .expect(409);
  expect(db.rpc).toHaveBeenCalledWith(
    "gs_compare_action",
    expect.objectContaining({ p_consumer: "owner" }),
  );
  expect(fetch).not.toHaveBeenCalled();
});

it("settles only a verified comparison payment and handles callback replay", async () => {
  vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_fake");
  const row = {
    reference: "cmp-sample",
    amount: 100000,
    gs_consumers: { email: "buyer@example.org" },
  };
  const tx = {
    domain: "test",
    customer: { email: row.gs_consumers.email, customer_code: "CUS_A" },
    currency: "NGN",
    paid_at: "2026-12-23",
    reference: row.reference,
    status: "success",
  };
  const reply = (amount) => ({
    ok: true,
    json: async () => ({ status: true, data: { ...tx, amount } }),
  });
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(reply(1))
    .mockResolvedValueOnce(reply(row.amount));
  vi.stubGlobal("fetch", fetch);
  db.from.mockImplementation(() => ({
    select() {
      return this;
    },
    eq() {
      return this;
    },
    maybeSingle() {
      return { data: row };
    },
    upsert() {
      return { data: null };
    },
    update(patch) {
      this.patch = patch;
      return this;
    },
    is() {
      Object.assign(row, this.patch);
      return { data: null };
    },
  }));
  await expect(settle(row.reference)).rejects.toThrow();
  expect(row.paid_at).toBeUndefined();
  expect(await settle(row.reference, true)).toBe("comparison");
  expect(await settle(row.reference)).toBe("comparison");
  expect(row.paid_at).toBe(tx.paid_at);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(db.rpc).not.toHaveBeenCalled();
});
