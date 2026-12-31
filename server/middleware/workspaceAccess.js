import { supabaseAdmin } from "../lib/supabase.js";
import { workspaceStatus } from "../services/workspace.js";

export async function requireWriteAccess(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const { data, error } = await supabaseAdmin
    .from("gs_workspaces")
    .select("*")
    .eq("id", req.user.id)
    .single();
  if (error) throw error;
  if (
    !req.user.email_confirmed_at ||
    workspaceStatus(data).plan === "inactive"
  ) {
    const message =
      "This workspace is read-only. Activate a subscription in Settings to continue.";
    return res
      .status(402)
      .json({ code: "WORKSPACE_READ_ONLY", message, error: message });
  }
  next();
}
