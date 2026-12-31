import { requireWriteAccess } from "../middleware/workspaceAccess.js";
import { workspaceStatus } from "../services/workspace.js";
import { supabaseForUser } from "../lib/supabase.js";
import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";

import {
  getCustomers,
  createCustomer,
  getCustomer,
  updateCustomer,
  deleteCustomer,
} from "../controllers/customerController.js";
import {
  createAssessment,
  getAssessment,
} from "../controllers/assessmentController.js";
import { getSizing } from "../controllers/sizingController.js";
import {
  createQuotation,
  getQuotation,
  updateQuotation,
} from "../controllers/quotationController.js";
import {
  getLeads,
  claimLead,
  contactLead,
  convertLead,
} from "../controllers/leadController.js";
import {
  getProfile,
  updateProfile,
  uploadLogo,
} from "../controllers/profileController.js";

const router = Router();

/* All installer routes require authentication */
router.use(requireAuth);

async function readWorkspace(req) {
  const { data, error } = await supabaseForUser(req.token)
    .from("gs_workspaces")
    .select("*")
    .eq("id", req.user.id)
    .single();
  if (error) throw error;
  return workspaceStatus(data);
}
router.get("/workspace", async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const status = await readWorkspace(req);
  const test = process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_");
  res.json({
    ...status,
    serverTime: Date.now(),
    testSubscriptions: test && process.env.ALLOW_TEST_SUBSCRIPTIONS === "true",
    checkoutEnabled:
      process.env.BILLING_ENABLED === "true" &&
      Boolean(process.env.PAYSTACK_SOLO_PLAN) &&
      (test
        ? process.env.ALLOW_TEST_SUBSCRIPTIONS === "true"
        : process.env.ALLOW_LIVE_PAYMENTS === "true" &&
          !!process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_live_")),
  });
});
router.use("/leads", async (req, res, next) => {
  if (!(await readWorkspace(req)).canClaim)
    return res
      .status(403)
      .json({ message: "An approved, active paid workspace is required." });
  next();
});

router.use(
  ["/customers", "/assessments", "/sizing", "/quotations"],
  requireWriteAccess,
);

/* ── Customers ── */
router.get("/customers", getCustomers);
router.post("/customers", createCustomer);
router.get("/customers/:id", getCustomer);
router.put("/customers/:id", updateCustomer);
router.delete("/customers/:id", deleteCustomer);

/* ── Assessments ── */
router.post("/assessments", createAssessment);
router.get("/assessments/:id", getAssessment);

/* ── Sizing ── */
router.post("/sizing", getSizing);

/* ── Quotations ── */
router.post("/quotations", createQuotation);
router.get("/quotations/:id", getQuotation);
router.put("/quotations/:id", updateQuotation);

/* ── Leads ── */
router.get("/leads", getLeads);
router.put("/leads/:id/claim", claimLead);
router.put("/leads/:id/contact", contactLead);
router.put("/leads/:id/convert", convertLead);

/* ── Profile ── */
router.get("/profile", getProfile);
router.put("/profile", updateProfile);
router.post("/profile/logo", uploadLogo);

export default router;
