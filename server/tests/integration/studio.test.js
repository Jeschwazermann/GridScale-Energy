import { beforeEach, afterEach, it, vi, expect } from "vitest";
import express from "express";
import request from "supertest";
import studio from "../../routes/studio.js";
const db = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("../../lib/supabase.js", () => ({ supabaseAdmin: db }));
vi.mock("../../middleware/authMiddleware.js", () => ({
  requireAuth(req, res, next) {
    req.user = { id: "installer", email_confirmed_at: "2026-01-01" };
    next();
  },
}));
const app = express()
  .use(express.json())
  .use("/studio", studio)
  .use((err, req, res, next) => res.sendStatus(err.statusCode || 500));
let q;
beforeEach(() => {
  vi.stubEnv("PLATFORM_ADMIN_IDS", "admin");
  q = { data: null };
  for (const k of [
    "select",
    "eq",
    "maybeSingle",
    "single",
    "gt",
    "order",
    "limit",
    "or",
    "is",
    "insert",
  ])
    q[k] = vi.fn().mockReturnThis();
  db.from.mockReturnValue(q);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
it("denies shared changes and access to another workspace's snapshots and PDFs", async () => {
  await request(app)
    .post("/studio/shared")
    .send({ action: "create" })
    .expect(403);
  expect(db.from).not.toHaveBeenCalled();
  for (const path of ["other", "other/1/proposal"]) {
    q.eq.mockClear();
    await request(app)
      .get("/studio/history/" + path)
      .expect(404);
    expect(q.eq).toHaveBeenCalledWith("owner_id", "installer");
  }
});
it("includes only shared and own events and excludes private prices from admin", async () => {
  q.data = [];
  await request(app).get("/studio/library").expect(200);
  expect(q.or).toHaveBeenCalledWith("owner_id.is.null,owner_id.eq.installer");
  vi.stubEnv("PLATFORM_ADMIN_IDS", "installer");
  await request(app).get("/studio/shared").expect(200);
  expect(q.is).toHaveBeenCalledWith("owner_id", null);
});
it("keeps expired workspaces read only", async () => {
  q.data = { trial_ends_at: "2020-01-01" };
  await request(app).post("/studio/study").send({ save: true }).expect(402);
  expect(q.insert).not.toHaveBeenCalled();
});
it("returns the stored private model key for immediate selection", async () => {
  q.data = [];
  q.single.mockResolvedValueOnce({
    data: { trial_extended_until: "2099-01-01" },
  });
  const { body } = await request(app)
    .post("/studio/library")
    .send({
      action: "create",
      model: {
        name: "Example Pack",
        kind: "battery",
        source: "https://example.org/pack.pdf",
        specs: {
          volts: 48,
          ah: 100,
          minV: 44,
          recommendedA: 50,
          maxA: 80,
          parallel: 4,
          bankV: 48,
        },
      },
    })
    .expect(201);
  expect(body.key).toEqual(expect.any(String));
  expect(q.insert).toHaveBeenCalledWith(
    expect.objectContaining({
      model_key: body.key,
      owner_id: "installer",
      data: { model: expect.objectContaining({ private: true }) },
    }),
  );
});
