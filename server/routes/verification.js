import { adminEnabled, isAdmin } from "../services/administration.js";
import { Router } from "express";
import { randomUUID } from "node:crypto";
import { requireAuth } from "../middleware/authMiddleware.js";
import { supabaseAdmin as db } from "../lib/supabase.js";
import { application, isReviewer, review } from "../services/verification.js";
import { workspaceStatus } from "../services/workspace.js";

const router = Router();
const submissions = () => db.from("gs_applications");
const evidence = () => db.storage.from("installer-evidence");
async function read(q) {
  const { data, error } = await q;
  if (error) throw error;
  return data;
}
router.use(requireAuth, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
router.get("/", async (req, res) => {
  const workspace = await read(
    db.from("gs_workspaces").select("*").eq("id", req.user.id).single(),
  );
  const latest = await read(
    submissions()
      .select("*")
      .eq("workspace_id", req.user.id)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );
  const status = workspaceStatus(workspace);
  res.json({
    ...status,
    until: workspace.verified_until,
    latest,
    admin: isAdmin(req.user),
    reviewer: isReviewer(req.user.id),
  });
});
router.post("/", async (req, res) => {
  if (!req.user.email_confirmed_at)
    return res.status(403).json({ error: "Confirm your email first." });
  const details = application(req.body ?? {});
  const file = Buffer.from(
    typeof req.body.file === "string" ? req.body.file : "",
    "base64",
  );
  if (file.length > 3145728 || file.subarray(0, 5).toString() !== "%PDF-")
    return res.status(400).json({ error: "Provide a PDF up to 3 MB." });
  const id = randomUUID();
  const path = req.user.id + "/" + id + ".pdf";
  await read(
    evidence().upload(path, file, {
      contentType: "application/pdf",
      upsert: false,
    }),
  );
  const { data, error } = await db.rpc("gs_apply", {
    p_owner: req.user.id,
    p_id: id,
    p_details: details,
  });
  if (error) throw error;
  if (!data) {
    await evidence().remove([path]);
    return res
      .status(409)
      .json({ error: "Application already submitted or unavailable." });
  }
  res.sendStatus(201);
});

router.use("/admin", (req, res, next) =>
  isReviewer(req.user.id) ? next() : res.sendStatus(403),
);
router.get("/admin", async (req, res) => {
  const status = req.query.status === "approved" ? "approved" : "submitted";
  const page = Number(req.query.page || 0);
  if (!Number.isInteger(page) || page < 0 || page > 1000000)
    return res.sendStatus(400);
  const applications = adminEnabled()
    ? db.from("gs_current_applications")
    : submissions();
  let query = applications
    .select("id,workspace_id,details,decision,submitted_at")
    .eq("decision", status)
    .neq("workspace_id", req.user.id);
  if (req.query.workspace)
    query = query.eq("workspace_id", req.query.workspace);
  const rows = await read(
    query
      .order("submitted_at", { ascending: status === "submitted" })
      .order("id")
      .range(page * 25, page * 25 + 24),
  );
  res.json(rows);
});
router.get("/admin/:id/evidence", async (req, res) => {
  const row = await read(
    submissions()
      .select("workspace_id,id")
      .eq("id", req.params.id)
      .neq("workspace_id", req.user.id)
      .single(),
  );
  res.json(
    await read(
      evidence().createSignedUrl(
        row.workspace_id + "/" + row.id + ".pdf",
        120,
        { download: "verification.pdf" },
      ),
    ),
  );
});
router.post("/admin/:id", async (req, res) => {
  const done = await read(
    db.rpc("gs_review", {
      p_id: req.params.id,
      p_reviewer: req.user.id,
      ...review(req.body ?? {}),
    }),
  );
  if (!done)
    return res.status(409).json({
      error:
        "This application is unavailable or has changed. Refresh the queue.",
    });
  res.sendStatus(204);
});
export default router;
