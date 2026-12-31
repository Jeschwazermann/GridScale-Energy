import { workspaceStatus } from "../services/workspace.js";
import { Router } from "express";
import { supabaseAdmin as db } from "../lib/supabase.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { read } from "../services/fulfilment.js";
import { isAdmin } from "../services/administration.js";
import { isReviewer } from "../services/verification.js";
import { prices } from "../services/payments.js";

const router = Router();
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const pageSize = 25;
router.use(
  (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  },
  requireAuth,
  (req, res, next) => (isAdmin(req.user) ? next() : res.sendStatus(403)),
);

router.get("/", async (req, res) => {
  const summary = await read(db.rpc("gs_admin_overview"));
  const mrr =
    (summary.plans.liveSolo ?? 0) * prices.solo +
    (summary.plans.liveTeam ?? 0) * prices.team;
  res.json({ ...summary, mrr, reviewer: isReviewer(req.user.id) });
});

// Search terms stay out of access logs. Always use a fixed projection and bounded page.
router.post("/records", async (req, res) => {
  const {
    section,
    filter = "",
    page = 0,
    search = "",
    consumer,
  } = req.body ?? {};
  if (
    !Number.isInteger(page) ||
    page < 0 ||
    page > 1000000 ||
    typeof search !== "string" ||
    search.length > 254
  )
    return res.sendStatus(400);
  let query;
  switch (section) {
    case "access":
      query = db
        .from("gs_access_accounts")
        .select(
          "id,email,plan,paid_until,trial_started_at,trial_extended_until,complimentary_until,verification,verified_until",
        )
        .order("email")
        .order("id");
      break;
    case "customers":
      query = db
        .from("gs_consumers")
        .select("id,name,email")
        .order("email")
        .order("id");
      break;
    case "transactions":
      query = db
        .from("gs_classified_transactions")
        .select(
          "reference,amount,occurred_at,email,product,status,renewal,mode",
        )
        .order("occurred_at", { ascending: false })
        .order("reference");
      if (consumer !== undefined) {
        if (typeof consumer !== "string" || !uuid.test(consumer))
          return res.sendStatus(400);
        query = query.eq("consumer_id", consumer);
      }
      if (filter) {
        if (!["unconfirmed", "failed", "paid"].includes(filter))
          return res.sendStatus(400);
        query = query.eq("status", filter);
      }
      break;
    case "deliveries":
      query = db
        .from("gs_admin_deliveries")
        .select("reference,email,paid_at,retry_at,failure_stage,failed_at")
        .order("paid_at")
        .order("reference");
      break;
    case "complaints":
      query = db
        .from("gs_admin_complaints")
        .select(
          "id,email,subject,business,workspace_id,verification,message,created_at,resolution,resolved_at",
        )
        .order("created_at", { ascending: false })
        .order("id");
      query =
        filter === "resolved"
          ? query.not("resolved_at", "is", null)
          : query.is("resolved_at", null);
      break;
    default:
      return res.sendStatus(400);
  }
  if (search.trim()) {
    const field =
      section === "transactions" && !search.includes("@")
        ? "reference"
        : "email";
    query = query.eq(
      field,
      field === "email" ? search.trim().toLowerCase() : search.trim(),
    );
  }
  const rows = await read(query.range(page * pageSize, (page + 1) * pageSize));
  const items = rows.slice(0, pageSize);
  res.json({
    rows:
      section === "access"
        ? items.map((row) => ({
            id: row.id,
            email: row.email,
            ...workspaceStatus(row),
            grantable:
              row.id !== req.user.id &&
              row.verification !== "suspended" &&
              !(Date.parse(row.paid_until) > Date.now()),
            trialEligible:
              !row.plan &&
              !!row.trial_started_at &&
              !(Date.parse(row.complimentary_until) > Date.now()),
          }))
        : items,
    more: rows.length > pageSize,
  });
});

router.post("/access/:id", async (req, res) => {
  const { kind, days, reason } = req.body ?? {};
  if (
    !uuid.test(req.params.id) ||
    req.params.id === req.user.id ||
    !["trial", "complimentary"].includes(kind) ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > (kind === "trial" ? 30 : 365) ||
    typeof reason !== "string" ||
    reason.trim().length < 3 ||
    reason.length > 500
  )
    return res.sendStatus(400);
  const until = await read(
    db.rpc("gs_grant_access", {
      p_owner: req.params.id,
      p_actor: req.user.id,
      p_kind: kind,
      p_days: days,
      p_reason: reason.trim(),
    }),
  );
  if (!until)
    return res
      .status(409)
      .json({ error: "This workspace is ineligible. Refresh its status." });
  res.json({ until });
});

router.post("/complaints/:id/resolve", async (req, res) => {
  const notes = req.body?.resolution;
  if (
    !uuid.test(req.params.id) ||
    typeof notes !== "string" ||
    notes.trim().length < 3 ||
    notes.length > 1000
  )
    return res
      .status(400)
      .json({ error: "Enter a resolution between 3 and 1,000 characters." });
  const saved = await read(
    db
      .from("gs_complaints")
      .update({
        resolution: notes.trim(),
        resolved_by: req.user.id,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", req.params.id)
      .is("resolved_at", null)
      .or("workspace_id.is.null,workspace_id.neq." + req.user.id)
      .select("id")
      .maybeSingle(),
  );
  if (!saved)
    return res.status(409).json({
      error: "Already resolved, unavailable or assigned to your own workspace.",
    });
  res.sendStatus(204);
});
export default router;
