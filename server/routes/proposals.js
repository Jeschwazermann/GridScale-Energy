import { requireWriteAccess } from "../middleware/workspaceAccess.js";
import { Router } from "express";
import { randomBytes, createHash } from "node:crypto";
import { supabaseAdmin } from "../lib/supabase.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import {
  proposalOption,
  proposalExpiry,
  publicProposal,
} from "../services/proposals.js";

const router = Router();
const packages = () => supabaseAdmin.from("quote_packages");
const revisions = () => supabaseAdmin.from("quote_revisions");
const digest = (token) => createHash("sha256").update(token).digest("hex");
async function read(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// Tokens travel in the request body so they stay out of request URLs and logs.
router.post("/view", async (req, res) => {
  const { token, decision, selected, response } = req.body ?? {};
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token))
    return res.sendStatus(404);
  const active = (query) =>
    query
      .eq("token_hash", digest(token))
      .eq("current_version", true)
      .gt("expires_at", new Date().toISOString());
  const row = await read(active(revisions().select("*")).maybeSingle());
  if (!row) return res.sendStatus(410);
  if (decision === undefined) return res.json(publicProposal(row));
  if (
    !["accepted", "declined", "revision"].includes(decision) ||
    (decision === "accepted" &&
      (!Number.isInteger(selected) || !row.options[selected])) ||
    typeof response !== "string" ||
    response.length > 1000 ||
    (decision === "revision" && !response.trim())
  )
    return res.sendStatus(400);
  const updated = await read(
    active(
      revisions().update({
        decision,
        selected_option: decision === "accepted" ? selected : null,
        response: response.trim(),
        responded_at: new Date().toISOString(),
      }),
    )
      .is("decision", null)
      .select()
      .maybeSingle(),
  );
  if (!updated) return res.sendStatus(409);
  res.json(publicProposal(updated));
});

router.use(requireAuth);
router.use((req, res, next) =>
  req.method === "POST" && req.body?.revoke === true
    ? next()
    : requireWriteAccess(req, res, next),
);
router.get("/packages", async (req, res) => {
  res.json(
    await read(
      packages().select("name,items").eq("owner_id", req.user.id).order("name"),
    ),
  );
});
router.put("/packages", async (req, res) => {
  const { name, items } = proposalOption(req.body?.name, req.body?.items);
  await read(
    packages().upsert(
      { owner_id: req.user.id, name, items },
      { onConflict: "owner_id,name" },
    ),
  );
  res.sendStatus(204);
});
router.delete("/packages", async (req, res) => {
  if (typeof req.query.name !== "string") return res.sendStatus(400);
  await read(
    packages().delete().eq("owner_id", req.user.id).eq("name", req.query.name),
  );
  res.sendStatus(204);
});
router.get("/:id/history", async (req, res) => {
  const rows = await read(
    revisions()
      .select(
        "id,revision,saved_at,snapshot,options,decision,selected_option,response,responded_at,expires_at,current_version",
      )
      .eq("owner_id", req.user.id)
      .eq("quote_id", req.params.id)
      .order("revision", { ascending: false }),
  );
  res.json(rows);
});
router.post("/:id/share", async (req, res) => {
  const { alternatives = [], revoke = false } = req.body ?? {};
  const owned = (query) =>
    query
      .eq("owner_id", req.user.id)
      .eq("id", req.params.id)
      .eq("current_version", true);
  if (revoke) {
    await read(
      owned(revisions().update({ token_hash: null, expires_at: null })),
    );
    return res.sendStatus(204);
  }
  const row = await read(owned(revisions().select("*")).maybeSingle());
  if (!row || row.decision) return res.sendStatus(409);
  if (
    !Array.isArray(alternatives) ||
    alternatives.length > 2 ||
    new Set(alternatives).size !== alternatives.length ||
    alternatives.some((x) => typeof x !== "string" || x === "Standard")
  )
    return res.sendStatus(400);
  const options = [proposalOption("Standard", row.snapshot.line_items)];
  for (const name of alternatives) {
    const item = await read(
      packages()
        .select("items")
        .eq("owner_id", req.user.id)
        .eq("name", name)
        .maybeSingle(),
    );
    if (!item) return res.sendStatus(409);
    options.push(proposalOption(name, item.items));
  }
  if (options.some((o) => !o.total))
    throw new RangeError("Price each option before sharing.");
  const company = await read(
    supabaseAdmin
      .from("installers")
      .select("company_name")
      .eq("id", req.user.id)
      .single(),
  );
  const token = randomBytes(32).toString("hex");
  const expires_at = proposalExpiry(row.snapshot.validity_date);
  const updated = await read(
    owned(
      revisions().update({
        company: company.company_name,
        options,
        expires_at,
        token_hash: digest(token),
      }),
    )
      .is("decision", null)
      .select("id")
      .maybeSingle(),
  );
  if (!updated) return res.sendStatus(409);
  res.json({ token, expires_at });
});
router.use((err, req, res, next) => {
  if (err instanceof RangeError)
    return res.status(400).json({ message: err.message });
  next(err);
});
export default router;
