import { requireWriteAccess } from "../middleware/workspaceAccess.js";
import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { supabaseForUser } from "../lib/supabase.js";
import { catalogueRows } from "../services/catalogue.js";

const router = Router();
router.use(requireAuth, requireWriteAccess);
const table = (req) => supabaseForUser(req.token).from("equipment_catalogue");
router.get("/", async (req, res) => {
  const offset = Number(req.query.offset ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0) return res.sendStatus(400);
  const { data, error } = await table(req)
    .select("sku,description,cost,price")
    .eq("owner_id", req.user.id)
    .order("sku")
    .range(offset, offset + 199);
  if (error) throw error;
  res.json(data);
});
router.put("/", async (req, res) => {
  let rows;
  try {
    rows = catalogueRows(req.body?.items, req.user.id);
  } catch (error) {
    if (error instanceof RangeError)
      return res.status(400).json({ message: error.message });
    throw error;
  }
  const { error } = await table(req).upsert(rows, {
    onConflict: "owner_id,sku",
  });
  if (error) throw error;
  res.sendStatus(204);
});
router.delete("/", async (req, res) => {
  if (typeof req.query.sku !== "string" || !req.query.sku)
    return res.sendStatus(400);
  const { error } = await table(req)
    .delete()
    .eq("owner_id", req.user.id)
    .eq("sku", req.query.sku);
  if (error) throw error;
  res.sendStatus(204);
});
export default router;
