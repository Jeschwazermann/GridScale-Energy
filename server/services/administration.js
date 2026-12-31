import { supabaseAdmin as db } from "../lib/supabase.js";
import { planCode } from "./payments.js";

const admins = () =>
  (process.env.PLATFORM_ADMIN_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
export const adminEnabled = () => admins().length > 0;
export const isAdmin = (user) =>
  !!user?.email_confirmed_at && admins().includes(user.id);

// Only called after authenticating the webhook. Preserve unmatched invoices for reconciliation.
export async function recordInvoiceFailure(data) {
  const reference = data?.invoice_code;
  if (typeof reference !== "string" || !reference || reference.length > 150)
    return;
  const customer = data.customer?.customer_code;
  const ngn = !data.currency || data.currency === "NGN";
  const plan = planCode(data.subscription || {}) || planCode(data);
  const amount =
    Number.isSafeInteger(data.amount) &&
    data.amount >= 0 &&
    data.amount <= 2147483647
      ? data.amount
      : null;
  let order = null;
  if (ngn && customer && (typeof plan === "string" || amount)) {
    let query = db
      .from("gs_orders")
      .select("reference")
      .eq("customer_code", customer)
      .in("product", ["solo", "team"])
      .not("paid_at", "is", null);
    query =
      typeof plan === "string"
        ? query.eq("plan_code", plan)
        : query.eq("amount", amount);
    const result = await query
      .order("paid_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (result.error) throw result.error;
    order = result.data?.reference ?? null;
  }
  const { error } = await db.from("gs_payment_failures").upsert(
    {
      reference,
      kind: "invoice",
      subscription_order: order,
      amount: ngn && (data.currency || order) ? amount : null,
    },
    { onConflict: "reference", ignoreDuplicates: true },
  );
  if (error) throw error;
}

// Never let monitoring errors replace a payment validation or delivery error.
export async function monitorFailure(write) {
  if (!adminEnabled()) return;
  try {
    const { error } = await write();
    if (error) throw error;
  } catch {
    console.error(
      "Unable to record billing failure. Check the administration migration.",
    );
  }
}

export async function checkFailure(order, tx, reference) {
  if (
    tx.status === "failed" &&
    tx.reference === reference &&
    order?.reference === reference &&
    tx.amount === order.amount &&
    tx.currency === "NGN" &&
    tx.customer?.email?.toLowerCase() === order.email
  ) {
    await monitorFailure(() =>
      db
        .from("gs_payment_failures")
        .upsert(
          { kind: "checkout", reference },
          { onConflict: "reference", ignoreDuplicates: true },
        ),
    );
  }
}
