import { Router } from "express";
import { randomUUID } from "node:crypto";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requireWriteAccess } from "../middleware/workspaceAccess.js";
import { supabaseAdmin as db } from "../lib/supabase.js";
import { read } from "../services/fulfilment.js";
import { isAdmin } from "../services/administration.js";
import { getIrradianceForLocation } from "../services/irradiationService.js";
import {
  fields,
  catalogue,
  validateModel,
  amount,
  label,
  link,
  check,
} from "../services/equipment.js";
import { parameters, loadFields, design } from "../services/design.js";
import { documentPdf } from "../services/designPdf.js";

const router = Router({ caseSensitive: true });
router.use(requireAuth, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  if (req.path.startsWith("/shared"))
    return isAdmin(req.user) ? next() : res.sendStatus(403);
  return requireWriteAccess(req, res, next);
});
async function library(owner) {
  const events = [];
  let seq = 0;
  for (;;) {
    let q = db
      .from("gs_model_events")
      .select("id,seq,model_key,data")
      .gt("seq", seq)
      .order("seq")
      .limit(500);
    q = owner
      ? q.or("owner_id.is.null,owner_id.eq." + owner)
      : q.is("owner_id", null);
    const rows = await read(q);
    if (!rows.length) break;
    events.push(...rows);
    seq = rows.at(-1).seq;
    if (rows.length < 500) break;
  }
  return catalogue(events);
}
for (const shared of [true, false]) {
  const path = shared ? "/shared" : "/library";
  router.get(path, async (req, res) => {
    const models = await library(shared ? null : req.user.id);
    res.json({
      models: models.filter((m) => shared || !m.retired),
      parameters,
      loadFields,
      fields,
    });
  });
  router.post(path, async (req, res) => {
    const owner = shared ? null : req.user.id;
    const { action, key, model, price, market } = req.body ?? {};
    const old = (await library(owner)).find((m) => m.key === key);
    let data;
    if (action === "create" || action === "revise") {
      const valid = validateModel(model ?? {});
      if (action === "revise")
        check(
          old?.ready &&
            old.kind === valid.kind &&
            (shared || old.private) &&
            old.name === valid.name,
          "Revise an existing model without changing its identity.",
        );
      data = { model: { ...valid, private: !shared } };
    } else {
      check(old, "Unknown model.");
      if (shared && ["retire", "restore"].includes(action))
        data = { retired: action === "retire" };
      else if (shared && action === "market") {
        const date = label(market?.date, 10);
        check(
          /^\d{4}-\d\d-\d\d$/.test(date) &&
            Date.parse(date) <= Date.now() &&
            new Date(date).toISOString().startsWith(date),
          "Enter a valid observation date.",
        );
        data = {
          market: {
            date,
            source: link(market.source),
            price: amount(market.price, 1),
          },
        };
      } else {
        check(action === "price" && !shared, "Invalid action.");
        data = {
          price: {
            sell: amount(price?.sell, 1),
            cost: price?.cost == null ? null : amount(price.cost),
            date: new Date().toISOString(),
          },
        };
      }
    }
    const modelKey = action === "create" ? randomUUID() : old.key;
    await read(
      db
        .from("gs_model_events")
        .insert({
          owner_id: owner,
          author_id: req.user.id,
          model_key: modelKey,
          data,
        }),
    );
    res.status(201).json({ key: modelKey });
  });
}
const designs = (req) =>
  db.from("gs_designs").select("*").eq("owner_id", req.user.id);
router.get("/history", async (req, res) =>
  res.json(
    await read(
      db
        .from("gs_designs")
        .select("id,name,assessment_id,created_at,project_id")
        .eq("owner_id", req.user.id)
        .order("created_at", { ascending: false })
        .limit(100),
    ),
  ),
);
router.get("/history/:id", async (req, res) => {
  const row = await read(designs(req).eq("id", req.params.id).maybeSingle());
  if (!row) return res.sendStatus(404);
  res.json(row);
});
router.get("/history/:id/:option/:type", async (req, res) => {
  const row = await read(designs(req).eq("id", req.params.id).maybeSingle());
  if (!row) return res.sendStatus(404);
  const buffer = await documentPdf(
    row,
    amount(Number(req.params.option), 0, 2, true),
    req.params.type,
  );
  res.type("application/pdf").send(buffer);
});
router.post("/study", async (req, res) => {
  const { input, assessmentId, parent, save } = req.body ?? {};
  let customer = null,
    project = randomUUID();
  if (assessmentId) {
    const row = await read(
      db
        .from("assessments")
        .select("id,customer_id,customers!inner(id,name,installer_id)")
        .eq("id", label(assessmentId))
        .eq("installer_id", req.user.id)
        .eq("customers.installer_id", req.user.id)
        .maybeSingle(),
    );
    check(row, "Assessment unavailable.");
    customer = { id: row.customer_id, name: row.customers.name };
  }
  if (parent) {
    const previous = await read(
      designs(req).eq("id", label(parent)).maybeSingle(),
    );
    check(
      previous && previous.assessment_id === (assessmentId || null),
      "Project unavailable.",
    );
    project = previous.project_id;
  }
  const state = label(input?.state, 60),
    lga = input.lga ? label(input.lga, 80) : "";
  const models = await library(req.user.id);
  let resource = await getIrradianceForLocation({ state, lga });
  if (
    !Array.isArray(resource.monthlyData) ||
    resource.monthlyData.length !== 12 ||
    !resource.monthlyData.every((x) => x > 0 && x <= 12 && Number.isFinite(x))
  )
    resource = await getIrradianceForLocation({ state });
  const snapshot = {
    ...design(input, models, resource),
    customer,
    latitude: resource.latitude,
    longitude: resource.longitude,
  };
  if (!save) return res.json({ snapshot, assessment_id: assessmentId || null });
  const row = await read(
    db
      .from("gs_designs")
      .insert({
        owner_id: req.user.id,
        project_id: project,
        assessment_id: assessmentId || null,
        name: snapshot.input.name,
        snapshot,
      })
      .select()
      .single(),
  );
  res.status(201).json(row);
});
export default router;
