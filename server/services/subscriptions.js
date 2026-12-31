import { supabaseAdmin as db } from "../lib/supabase.js";
import { AppError } from "../utils/AppError.js";
import { planCode } from "./payments.js";

export function billingMode() {
  const key = process.env.PAYSTACK_SECRET_KEY || "";
  if (key.startsWith("sk_test_")) return "test";
  if (key.startsWith("sk_live_") && process.env.ALLOW_LIVE_PAYMENTS === "true")
    return "live";
  throw new AppError("Billing configuration unavailable.", 503);
}

export function subscriptionMode() {
  const mode = billingMode();
  if (mode === "test" && process.env.ALLOW_TEST_SUBSCRIPTIONS !== "true")
    throw new AppError(
      "Subscriptions are unavailable while payments are in test mode.",
      503,
    );
  return mode;
}

export async function recordMode(reference, mode, workspace_id = null) {
  const { error } = await db
    .from("gs_payment_modes")
    .upsert(
      { reference, mode, workspace_id },
      { onConflict: "reference", ignoreDuplicates: true },
    );
  if (error) throw error;
}

// Called only after verification of the transaction, never from checkout parameters.
export async function classifyCharge(order, tx) {
  const mode = order.workspace_id ? subscriptionMode() : billingMode();
  if (tx.domain !== mode)
    throw new AppError("Unexpected payment environment.", 409);
  await recordMode(tx.reference, mode, order.workspace_id);
}

const kinds = new Map([
  ["subscription.create", "created"],
  ["subscription.not_renew", "non_renewing"],
  ["subscription.disable", "cancelled"],
  ["invoice.payment_failed", "failed"],
]);

// Signed notifications are advisory. Only verified charges change the paid-through date.
export async function subscriptionEvent(event, data) {
  const kind = kinds.get(event);
  if (!kind || !data) return;
  const sub = data.subscription || data;
  const subscription_code = sub.subscription_code;
  const customer_code =
    data.customer?.customer_code || sub.customer?.customer_code;
  const plan_code = planCode(sub) || planCode(data);
  const id = kind === "failed" ? data.invoice_code : subscription_code;
  if (
    ![subscription_code, customer_code, plan_code, id].every(
      (v) => typeof v === "string" && v.length > 0 && v.length <= 150,
    )
  )
    return;
  const mode = billingMode();
  if (data.domain && data.domain !== mode) return;
  const occurred =
    data.paid_at || (kind === "created" && (sub.createdAt || sub.created_at));
  const { error } = await db.from("gs_subscription_events").upsert(
    {
      event_key: kind + "-" + id,
      customer_code,
      plan_code,
      subscription_code,
      kind,
      mode,
      ...(occurred && Number.isFinite(Date.parse(occurred))
        ? { occurred_at: new Date(occurred).toISOString() }
        : {}),
    },
    { onConflict: "event_key", ignoreDuplicates: true },
  );
  if (error) throw error;
}

export async function renewalStatus(owner) {
  const { data: order, error } = await db
    .from("gs_orders")
    .select("customer_code,plan_code,paid_at,gs_charges(paid_at)")
    .eq("workspace_id", owner)
    .not("paid_at", "is", null)
    .order("paid_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!order?.customer_code || !order.plan_code) return null;
  const { data: events, error: failure } = await db
    .from("gs_subscription_events")
    .select("subscription_code,kind,occurred_at")
    .eq("customer_code", order.customer_code)
    .eq("plan_code", order.plan_code)
    .eq("mode", billingMode())
    .order("occurred_at", { ascending: false })
    .limit(100);
  if (failure) throw failure;
  const created = events.find((e) => e.kind === "created");
  const latest = Math.max(
    Date.parse(order.paid_at),
    ...order.gs_charges.map((c) => Date.parse(c.paid_at)),
  );
  const current = events.filter(
    (e) =>
      (!created || e.subscription_code === created.subscription_code) &&
      Date.parse(e.occurred_at) >= Date.parse(order.paid_at),
  );
  if (current.some((e) => e.kind === "cancelled")) return "cancelled";
  if (current.some((e) => e.kind === "non_renewing")) return "non_renewing";
  return current.some(
    (e) => e.kind === "failed" && Date.parse(e.occurred_at) > latest,
  )
    ? "failed"
    : null;
}
