import { requireWriteAccess } from "../middleware/workspaceAccess.js";
import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { catalogue, calculateScenario } from "../services/engineering.js";
import { supabaseAdmin, supabaseForUser } from "../lib/supabase.js";

const router = Router();
router.use(requireAuth, requireWriteAccess);
router.get("/", (_, res) => res.json(catalogue));
router.get("/scenarios", async (req, res) => {
  const { data, error } = await supabaseForUser(req.token)
    .from("engineering_scenarios")
    .select("*")
    .eq("owner_id", req.user.id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  res.json(data);
});
router.post("/", async (req, res) => {
  const { tool, inputs, name } = req.body ?? {};
  let snapshot;
  try {
    snapshot = calculateScenario(tool, inputs);
  } catch (error) {
    if (error instanceof RangeError)
      return res.status(400).json({ message: error.message });
    throw error;
  }
  if (name === undefined) return res.json(snapshot);
  if (typeof name !== "string" || !name.trim() || name.length > 80)
    return res
      .status(400)
      .json({ message: "Enter a scenario name up to 80 characters." });
  const { data, error } = await supabaseAdmin
    .from("engineering_scenarios")
    .insert({ owner_id: req.user.id, name: name.trim(), snapshot })
    .select()
    .single();
  if (error) throw error;
  res.status(201).json(data);
});
export default router;
