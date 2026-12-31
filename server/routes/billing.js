import {
  subscriptionMode,
  subscriptionEvent,
  billingMode,
  recordMode,
  renewalStatus,
} from "../services/subscriptions.js";
import {
  adminEnabled,
  recordInvoiceFailure,
} from "../services/administration.js";
import comparisons from "./comparisons.js";
import { Router } from "express";
import { randomBytes, createHash, randomUUID } from "node:crypto";
import { supabaseAdmin as db } from "../lib/supabase.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { AppError } from "../utils/AppError.js";
import { reportSnapshot } from "../services/report.js";
import { paystack, prices, signatureValid } from "../services/payments.js";
import { read, mail, settle, orders, bucket } from "../services/fulfilment.js";

const router = Router();
const links = () => db.from("gs_report_links");
const hash = (s) => createHash("sha256").update(s).digest("hex");
const ago = (ms) => new Date(Date.now() - ms).toISOString();
router.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    process.env.BILLING_ENABLED !== "true" ||
    !process.env.CLIENT_URL ||
    !process.env.PAYSTACK_SECRET_KEY
  )
    return res.sendStatus(503);
  next();
});
router.post("/webhook", async (req, res) => {
  if (!req.rawBody || !signatureValid(req.rawBody, req.headers))
    return res.sendStatus(401);
  if (req.body?.event === "charge.success")
    await settle(req.body.data?.reference, true);
  await subscriptionEvent(req.body?.event, req.body?.data);
  if (req.body?.event === "invoice.payment_failed" && adminEnabled()) {
    const data = req.body.data;
    if (data?.domain && data.domain !== billingMode())
      return res.sendStatus(200);
    await recordInvoiceFailure(data);
    if (
      typeof data?.invoice_code === "string" &&
      data.invoice_code.length <= 150
    )
      await recordMode(data.invoice_code, billingMode());
  }
  res.sendStatus(200);
});
router.post("/verify", async (req, res) =>
  res.json({ product: await settle(req.body?.reference) }),
);

const cooldown = 300;
const sending = new Set();
function retry(res, seconds) {
  return res
    .set("Retry-After", String(seconds))
    .status(429)
    .json({ retryAfter: seconds });
}

router.post("/reports/request", async (req, res) => {
  if (!process.env.RESEND_API_KEY || !process.env.REPORT_FROM)
    return res.sendStatus(503);
  const { email, name, inputs } = req.body ?? {};
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ||
    (inputs && (typeof name !== "string" || !name.trim() || name.length > 100))
  )
    return res.sendStatus(400);
  const address = email.toLowerCase();
  if (sending.has(address)) return retry(res, 5);
  sending.add(address);
  try {
    const [recent] = await read(
      links()
        .select("created_at")
        .eq("email", address)
        .gt("created_at", ago(cooldown * 1000))
        .order("created_at", { ascending: false })
        .limit(1),
    );
    if (recent) {
      const remaining =
        Math.ceil((Date.parse(recent.created_at) - Date.now()) / 1000) +
        cooldown;
      return retry(res, Math.max(1, Math.min(cooldown, remaining)));
    }
    const token = randomBytes(32).toString("hex");
    const token_hash = hash(token);
    await read(
      links().insert({
        email: address,
        name: inputs ? name.trim() : "",
        snapshot: inputs ? reportSnapshot(inputs) : null,
        token_hash,
      }),
    );
    try {
      await mail(
        address,
        "Verify your GridScale Africa email",
        "Open this private link within 30 minutes to " +
          (inputs
            ? "review your energy assessment options"
            : "retrieve your purchases and quotation requests") +
          ". If you didn't request this, ignore this email.\n\n" +
          process.env.CLIENT_URL +
          "/reports#" +
          token,
        randomUUID(),
      );
    } catch (error) {
      // A definite provider rejection should not lock the customer out.
      if (error.statusCode === 503)
        await read(links().delete().eq("token_hash", token_hash));
      throw error;
    }
    res.status(202).json({ retryAfter: cooldown });
  } finally {
    sending.delete(address);
  }
});

async function verifiedLink(req) {
  const token = req.body?.token;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token))
    throw new AppError("Invalid link.", 403);
  const link = await read(
    links()
      .select("*")
      .eq("token_hash", hash(token))
      .gt("created_at", ago(1800000))
      .maybeSingle(),
  );
  if (!link)
    throw new AppError("This link expired. Request another email.", 410);
  return link;
}
router.use("/comparisons", comparisons(verifiedLink));
router.post("/reports", async (req, res) => {
  const link = await verifiedLink(req);
  const rows = await read(
    orders()
      .select("reference,paid_at,pdf_path")
      .eq("product", "report")
      .eq("email", link.email)
      .not("paid_at", "is", null)
      .order("paid_at", { ascending: false }),
  );
  const row = rows.find((o) => o.reference === req.body.download);
  if (row?.pdf_path)
    return res.json(await read(bucket().createSignedUrl(row.pdf_path, 300)));
  const ref = "gs-" + link.token_hash.slice(0, 32);
  res.json({
    support: adminEnabled(),
    hasAssessment: !!link.snapshot,
    available: !!link.snapshot && !rows.some((o) => o.reference === ref),
    daily: link.snapshot?.result.energy.dailyKWh,
    reports: rows.map((o) => ({
      id: o.reference,
      date: o.paid_at,
      ready: !!o.pdf_path,
    })),
  });
});

router.post("/support", async (req, res) => {
  if (!adminEnabled()) return res.sendStatus(404);
  const { email } = await verifiedLink(req);
  const { subject, message } = req.body;
  if (subject === undefined) {
    const rows = await read(
      db
        .from("gs_support_subjects")
        .select("subject,occurred_at")
        .eq("email", email)
        .order("occurred_at", { ascending: false })
        .limit(100),
    );
    return res.json(rows);
  }
  if (
    typeof subject !== "string" ||
    subject.length > 180 ||
    typeof message !== "string" ||
    message.trim().length < 10 ||
    message.length > 2000
  )
    return res
      .status(400)
      .json({ error: "Choose a request and enter 10 to 2,000 characters." });
  const filed = await read(
    db.rpc("gs_file_complaint", {
      p_email: email,
      p_subject: subject,
      p_message: message.trim(),
    }),
  );
  if (!filed)
    return res.status(409).json({
      error: "This request is unavailable or already has an open complaint.",
    });
  res.sendStatus(201);
});

async function initialize(order) {
  const existing = await read(
    orders()
      .select("authorization_url,paid_at")
      .eq("reference", order.reference)
      .maybeSingle(),
  );
  if (existing?.paid_at) throw new AppError("Already paid.", 409);
  if (existing?.authorization_url) return { url: existing.authorization_url };
  if (existing)
    throw new AppError(
      "Checkout already started. Request another link if needed.",
      409,
    );
  const { error } = await orders().insert(order);
  if (error?.code === "23505")
    throw new AppError(
      "A checkout already exists. Refresh and try again.",
      409,
    );
  if (error) throw error;
  const checkout = await paystack("transaction/initialize", {
    email: order.email,
    amount: order.amount,
    currency: "NGN",
    reference: order.reference,
    callback_url: process.env.CLIENT_URL + "/payment-result",
    ...(order.plan_code ? { plan: order.plan_code, channels: ["card"] } : {}),
  });
  await read(
    orders()
      .update({ authorization_url: checkout.authorization_url })
      .eq("reference", order.reference),
  );
  return { url: checkout.authorization_url };
}
router.post("/reports/checkout", async (req, res) => {
  const link = await verifiedLink(req);
  if (!link.snapshot) return res.sendStatus(403);
  const consumer = await read(
    db
      .from("gs_consumers")
      .upsert({ email: link.email, name: link.name }, { onConflict: "email" })
      .select("id")
      .single(),
  );
  res.json(
    await initialize({
      reference: "gs-" + link.token_hash.slice(0, 32),
      email: link.email,
      product: "report",
      amount: prices.report,
      consumer_id: consumer.id,
      snapshot: link.snapshot,
    }),
  );
});
router.use(requireAuth);
router.get("/renewal", async (req, res) =>
  res.json({ status: await renewalStatus(req.user.id) }),
);
router.get("/history", async (req, res) => {
  const rows = await read(
    orders()
      .select("product,gs_charges(reference,amount,paid_at)")
      .eq("workspace_id", req.user.id),
  );
  res.json(
    rows
      .flatMap((o) => o.gs_charges.map((c) => ({ ...c, product: o.product })))
      .sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at)),
  );
});
router.post("/subscribe", async (req, res) => {
  const product = req.body?.product;
  if (!["solo", "team"].includes(product) || !req.user.email_confirmed_at)
    return res.sendStatus(400);
  if (product === "team" && process.env.TEAM_BILLING !== "true")
    return res.sendStatus(503);
  subscriptionMode();
  const plan_code = process.env["PAYSTACK_" + product.toUpperCase() + "_PLAN"];
  if (!plan_code) return res.sendStatus(503);
  const workspace = await read(
    db.from("gs_workspaces").select("*").eq("id", req.user.id).single(),
  );
  if (Date.parse(workspace.paid_until) > Date.now())
    throw new AppError("Subscription already active.", 409);
  const plan = await paystack("plan/" + encodeURIComponent(plan_code));
  if (
    plan.interval !== "monthly" ||
    plan.currency !== "NGN" ||
    plan.amount !== prices[product]
  )
    return res.sendStatus(503);
  const pending = await read(
    orders()
      .select("*")
      .eq("workspace_id", req.user.id)
      .is("paid_at", null)
      .gt("created_at", ago(1800000))
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );
  if (
    pending &&
    (pending.product !== product || pending.plan_code !== plan_code)
  )
    throw new AppError(
      "Another checkout is open. Please wait 30 minutes.",
      409,
    );
  res.json(
    await initialize(
      pending ?? {
        reference: "gs-" + randomUUID(),
        workspace_id: req.user.id,
        email: req.user.email.toLowerCase(),
        product,
        amount: prices[product],
        plan_code,
      },
    ),
  );
});
export default router;
