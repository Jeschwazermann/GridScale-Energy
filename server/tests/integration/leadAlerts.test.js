import { afterEach, beforeEach, expect, it, vi } from "vitest";
import request from "supertest";
import express from "express";
import { createHash } from "node:crypto";
import alerts from "../../routes/alerts.js";

const settings = vi.hoisted(() => ({
  upsert: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  gt: vi.fn(),
}));
vi.mock("../../lib/supabase.js", () => ({
  supabaseAdmin: { from: () => settings },
}));
vi.mock("../../middleware/authMiddleware.js", () => ({
  requireAuth(req, res, next) {
    req.user = { id: "user-id" };
    next();
  },
}));
const app = express().use(express.json()).use(alerts);
const secret = "test".repeat(10);
const message = {
  chat: { id: 42, type: "private" },
  from: { id: 42 },
  text: "/start " + "t".repeat(43),
};
beforeEach(() => {
  vi.stubEnv("LEAD_ALERTS_ENABLED", "true");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "unused");
  vi.stubEnv("TELEGRAM_BOT_NAME", "gridtestbot");
  vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", secret);
  settings.upsert.mockResolvedValue({ data: null });
  settings.update.mockReturnValue(settings);
  settings.eq.mockReturnValue(settings);
  settings.gt.mockResolvedValue({ error: null });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("pairs an authenticated installer via a hashed, expiring Telegram link", async () => {
  const { body } = await request(app).post("/connect").expect(200);
  const token = new URL(body.url).searchParams.get("start");
  expect(token).toHaveLength(43);
  const saved = settings.upsert.mock.calls[0][0];
  expect(saved.workspace_id).toBe("user-id");
  expect(saved.link_hash).toBe(
    createHash("sha256").update(token).digest("hex"),
  );
  expect(Date.parse(saved.link_until) - Date.now()).toBeGreaterThan(590000);
  await request(app)
    .post("/telegram")
    .set("x-telegram-bot-api-secret-token", secret)
    .send({ message: { ...message, text: "/start " + token } })
    .expect(204);
  expect(settings.update).toHaveBeenCalledWith({
    link_hash: null,
    link_until: null,
    telegram_chat: "42",
  });
  expect(settings.eq).toHaveBeenCalledWith("link_hash", saved.link_hash);
  expect(settings.gt).toHaveBeenCalledWith("link_until", expect.any(String));
});
it("rejects invalid Telegram secrets and ignores group messages", async () => {
  await request(app).post("/telegram").send({ message }).expect(401);
  await request(app)
    .post("/telegram")
    .set("x-telegram-bot-api-secret-token", secret)
    .send({ message: { ...message, chat: { type: "group", id: 42 } } })
    .expect(204);
  expect(settings.update).not.toHaveBeenCalled();
});
