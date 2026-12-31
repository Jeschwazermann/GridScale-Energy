import { classifyCharge } from "./subscriptions.js";
import { checkFailure, monitorFailure } from "./administration.js";
import { supabaseAdmin as db } from "../lib/supabase.js";
import { makeReport } from "./report.js";
import { paystack, planCode, verifyCharge, prices } from "./payments.js";
import { AppError } from "../utils/AppError.js";

export async function read(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
export const orders = () => db.from("gs_orders");
export async function mail(to, subject, text, key, attachments) {
  const result = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({
      from: process.env.REPORT_FROM,
      to: [to],
      subject,
      text,
      attachments,
    }),
  });
  if (!result.ok) throw new AppError("Email delivery unavailable.", 503);
}
export const bucket = () => db.storage.from("energy-reports");
export async function settle(reference, renewal = false) {
  if (
    typeof reference !== "string" ||
    !/^[a-zA-Z0-9.=_-]{5,150}$/.test(reference)
  )
    throw new AppError("Invalid payment reference.", 400);
  if (reference.startsWith("cmp-")) {
    const table = () => db.from("gs_comparisons");
    const row = await read(
      table()
        .select("reference,paid_at,amount,gs_consumers(email)")
        .eq("reference", reference)
        .maybeSingle(),
    );
    if (!row || row.amount !== prices.comparison)
      throw new AppError("Unknown comparison.", 404);
    if (!row.paid_at) {
      const tx = await paystack(
        "transaction/verify/" + encodeURIComponent(reference),
      );
      const order = {
        ...row,
        product: "comparison",
        email: row.gs_consumers.email,
      };
      await checkFailure(order, tx, reference);
      verifyCharge(order, tx, reference);
      await classifyCharge(order, tx);
      await read(
        table()
          .update({ paid_at: tx.paid_at })
          .eq("reference", reference)
          .is("paid_at", null),
      );
    }
    return "comparison";
  }
  let order = await read(
    orders().select("*").eq("reference", reference).maybeSingle(),
  );
  if (!order && !renewal) throw new AppError("Unknown order.", 404);
  if (order?.paid_at) return order.product;
  const tx = await paystack(
    "transaction/verify/" + encodeURIComponent(reference),
  );
  if (!order && planCode(tx) && tx.customer?.customer_code) {
    order = await read(
      orders()
        .select("*")
        .eq("plan_code", planCode(tx))
        .eq("customer_code", tx.customer.customer_code)
        .not("paid_at", "is", null)
        .order("paid_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    );
  }
  await checkFailure(order, tx, reference);
  verifyCharge(order, tx, reference);
  await classifyCharge(order, tx);
  await read(
    db.rpc("gs_settle", {
      p_order: order.reference,
      p_reference: reference,
      p_amount: tx.amount,
      p_paid: tx.paid_at,
      p_customer: tx.customer.customer_code,
    }),
  );
  return order.product;
}

export async function deliverNext() {
  const now = new Date().toISOString();
  const pending = (q) =>
    q
      .eq("product", "report")
      .not("paid_at", "is", null)
      .is("delivered_at", null)
      .lte("retry_at", now);
  const first = await read(
    pending(orders().select("reference"))
      .order("retry_at")
      .limit(1)
      .maybeSingle(),
  );
  if (!first) return;
  const row = await read(
    pending(
      orders().update({
        retry_at: new Date(Date.now() + 300000).toISOString(),
      }),
    )
      .eq("reference", first.reference)
      .select()
      .maybeSingle(),
  );
  if (!row) return;
  const path = row.consumer_id + "/" + row.reference + ".pdf";
  let stage = "download";
  try {
    let pdf;
    if (row.pdf_path) {
      pdf = Buffer.from(
        await (await read(bucket().download(row.pdf_path))).arrayBuffer(),
      );
    } else {
      stage = "render";
      pdf = await makeReport(row.snapshot);
      stage = "upload";
      await read(
        bucket().upload(path, pdf, {
          contentType: "application/pdf",
          upsert: true,
        }),
      );
      stage = "save-path";
      await read(
        orders().update({ pdf_path: path }).eq("reference", row.reference),
      );
    }
    stage = "email";
    await mail(
      row.email,
      "Your GridScale Africa energy report",
      "Your technical assessment is attached. Retrieve another copy at " +
        process.env.CLIENT_URL +
        "/reports",
      "report-" + row.reference,
      [{ filename: "GridScale-energy.pdf", content: pdf.toString("base64") }],
    );
    stage = "mark-delivered";
    await read(
      orders()
        .update({ delivered_at: new Date().toISOString() })
        .eq("reference", row.reference),
    );
  } catch (cause) {
    await monitorFailure(() =>
      orders()
        .update({ failure_stage: stage, failed_at: new Date().toISOString() })
        .eq("reference", row.reference)
        .eq("retry_at", row.retry_at)
        .is("delivered_at", null),
    );
    // Keep provider messages, addresses and assessment data out of production logs.
    throw Object.assign(new Error("Report delivery failed", { cause }), {
      stage,
    });
  }
}

export async function notifyComparison() {
  const job = await read(db.rpc("gs_ready_comparison"));
  if (!job) return;
  await mail(
    job.email,
    "Your solar quotations are ready",
    "At least two installers have submitted quotes. Visit " +
      process.env.CLIENT_URL +
      "/reports to request a private link and unlock the comparison for ₦1,000. No additional fee applies for a third quote.",
    "compare-" + job.id,
  );
  await read(
    db
      .from("gs_comparisons")
      .update({ notified_at: new Date().toISOString() })
      .eq("id", job.id),
  );
}

export async function remindTrial() {
  const job = await read(db.rpc("gs_next_trial_notice"));
  if (!job) return;
  const expiry = new Date(job.expires_at);
  const when = expiry.toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  });
  await mail(
    job.email,
    "Your GridScale trial ends soon",
    "Your installer trial ends on " +
      when +
      " WAT. Your records will remain available in read-only mode. " +
      "To keep creating assessments and quotations, choose a plan at " +
      process.env.CLIENT_URL +
      "/installer/settings",
    ["trial", job.workspace_id, expiry.getTime(), job.days].join("-"),
  );
  await read(
    db
      .from("gs_trial_notices")
      .update({ sent_at: new Date().toISOString() })
      .eq("workspace_id", job.workspace_id)
      .eq("expires_at", job.expires_at)
      .eq("days", job.days),
  );
}
