import { it, expect, vi } from "vitest";
import express from "express";
import request from "supertest";
import { createHash } from "node:crypto";
import proposals from "../../routes/proposals.js";

const db = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("../../lib/supabase.js", () => ({ supabaseAdmin: db }));
const app = express().use(express.json()).use("/api/proposals", proposals);
it("checks the current token and allows only the first response", async () => {
  const token = "a".repeat(64);
  const row = {
    token_hash: createHash("sha256").update(token).digest("hex"),
    current_version: true,
    decision: null,
    snapshot: { customer_id: "private" },
    options: [{ name: "Standard" }],
    expires_at: "2099-01-01T00:00:00.000Z",
  };
  db.from.mockImplementation(() => {
    let match = true,
      patch;
    return {
      select() {
        return this;
      },
      eq(key, value) {
        match &&= row[key] === value;
        return this;
      },
      gt(key, value) {
        match &&= row[key] > value;
        return this;
      },
      is(key, value) {
        return this.eq(key, value);
      },
      update(values) {
        patch = values;
        return this;
      },
      maybeSingle() {
        return { data: match ? Object.assign(row, patch) : null };
      },
    };
  });
  const post = (body) =>
    request(app)
      .post("/api/proposals/view")
      .send({ token, ...body });
  await post({ token: "b".repeat(64) }).expect(410);
  await post({ decision: "accepted", selected: 2, response: "" }).expect(400);
  const result = await post({
    decision: "accepted",
    selected: 0,
    response: "Thanks",
  }).expect(200);
  expect(result.body).toMatchObject({ decision: "accepted", selected: 0 });
  expect(result.text).not.toContain("private");
  await post({ decision: "declined", response: "" }).expect(409);
  row.current_version = false;
  await post({}).expect(410);
});
