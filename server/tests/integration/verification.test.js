import { afterEach, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import verification from "../../routes/verification.js";

const db = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("../../lib/supabase.js", () => ({ supabaseAdmin: db }));
vi.mock("../../middleware/authMiddleware.js", () => ({
  requireAuth(req, res, next) {
    req.user = { id: "reviewer", email_confirmed_at: "2026-01-01" };
    next();
  },
}));
const app = express().use(express.json()).use(verification);
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("blocks review, evidence and queue access for an unlisted account", async () => {
  vi.stubEnv("VERIFICATION_ADMIN_IDS", "another");
  await request(app).get("/admin").expect(403);
  await request(app).get("/admin/example/evidence").expect(403);
  await request(app)
    .post("/admin/example")
    .send({ decision: "approved" })
    .expect(403);
  expect(db.from).not.toHaveBeenCalled();
  expect(db.rpc).not.toHaveBeenCalled();
});
it("takes reviewer identity from the authenticated session and handles stale decisions", async () => {
  vi.stubEnv("VERIFICATION_ADMIN_IDS", "reviewer");
  db.rpc.mockResolvedValue({ data: false });
  await request(app)
    .post("/admin/example")
    .send({
      reviewer: "spoofed",
      decision: "changes_requested",
      notes: "Missing evidence",
    })
    .expect(409);
  expect(db.rpc).toHaveBeenCalledWith(
    "gs_review",
    expect.objectContaining({ p_reviewer: "reviewer", p_id: "example" }),
  );
});
