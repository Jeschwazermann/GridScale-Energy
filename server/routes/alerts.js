import { Router } from "express";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { supabaseAdmin as db } from "../lib/supabase.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { read } from "../services/fulfilment.js";
import { telegramEnabled } from "../services/leadAlerts.js";

const router = Router();
const digest = (value) => createHash("sha256").update(value).digest();
const settings = () => db.from("gs_alert_settings");
const clear = { link_hash: null, link_until: null };

router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (process.env.LEAD_ALERTS_ENABLED !== "true") return res.sendStatus(503);
  next();
});
router.post("/telegram", async (req, res) => {
  if (
    !telegramEnabled() ||
    !timingSafeEqual(
      digest(req.get("x-telegram-bot-api-secret-token") || ""),
      digest(process.env.TELEGRAM_WEBHOOK_SECRET),
    )
  )
    return res.sendStatus(401);
  const msg = req.body?.message;
  if (
    msg?.chat?.type !== "private" ||
    !Number.isSafeInteger(msg.chat.id) ||
    msg.from?.id !== msg.chat.id
  )
    return res.sendStatus(204);
  const chat = String(msg.chat.id);
  if (msg.text === "/stop") {
    await read(
      settings()
        .update({ ...clear, telegram_chat: null })
        .eq("telegram_chat", chat),
    );
  } else {
    const match = /^\/start ([\w-]{43})$/.exec(msg.text || "");
    if (match) {
      const { error } = await settings()
        .update({ ...clear, telegram_chat: chat })
        .eq("link_hash", digest(match[1]).toString("hex"))
        .gt("link_until", new Date().toISOString());
      if (error && error.code !== "23505") throw error;
    }
  }
  res.sendStatus(204);
});
router.use(requireAuth);
router.get("/", async (req, res) => {
  const row = await read(
    settings()
      .select("email_enabled,telegram_chat")
      .eq("workspace_id", req.user.id)
      .maybeSingle(),
  );
  res.json({
    email: row?.email_enabled ?? true,
    connected: !!row?.telegram_chat,
    telegram: telegramEnabled(),
  });
});
router.put("/", async (req, res) => {
  const { email, disconnect } = req.body ?? {};
  if (typeof email !== "boolean" && disconnect !== true)
    return res.sendStatus(400);
  await read(
    settings().upsert(
      {
        workspace_id: req.user.id,
        ...(typeof email === "boolean" ? { email_enabled: email } : {}),
        ...(disconnect === true ? { ...clear, telegram_chat: null } : {}),
      },
      { onConflict: "workspace_id" },
    ),
  );
  res.sendStatus(204);
});
router.post("/connect", async (req, res) => {
  if (!telegramEnabled()) return res.sendStatus(503);
  const token = randomBytes(32).toString("base64url");
  await read(
    settings().upsert(
      {
        workspace_id: req.user.id,
        link_hash: digest(token).toString("hex"),
        link_until: new Date(Date.now() + 600000).toISOString(),
      },
      { onConflict: "workspace_id" },
    ),
  );
  res.json({
    url:
      "https://t.me/" +
      encodeURIComponent(process.env.TELEGRAM_BOT_NAME) +
      "?start=" +
      token,
  });
});
export default router;
