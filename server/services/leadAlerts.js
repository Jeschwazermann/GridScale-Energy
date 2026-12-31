import { supabaseAdmin as db } from "../lib/supabase.js";
import { mail, read } from "./fulfilment.js";

export function telegramEnabled() {
  return Boolean(
    process.env.TELEGRAM_BOT_TOKEN &&
      process.env.TELEGRAM_BOT_NAME &&
      process.env.TELEGRAM_WEBHOOK_SECRET?.length >= 32,
  );
}

export async function notify(job, recipient) {
  const url = new URL("/installer/leads", process.env.CLIENT_URL).href;
  const text =
    "A new solar enquiry is available in your service area. Sign in to check availability and claim it.\n" +
    url;
  if (job.channel === "email" && recipient?.email) {
    await mail(
      recipient.email,
      "New GridScale solar enquiry",
      text,
      "lead-" + job.id,
    );
  } else if (
    job.channel === "telegram" &&
    recipient?.chat &&
    telegramEnabled()
  ) {
    const result = await fetch(
      "https://api.telegram.org/bot" +
        process.env.TELEGRAM_BOT_TOKEN +
        "/sendMessage",
      {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: recipient.chat,
          text,
          link_preview_options: { is_disabled: true },
        }),
      },
    );
    if (!result.ok || !(await result.json()).ok)
      throw new Error("Telegram delivery failed");
  } else return "skipped";
  return "sent";
}

async function deliver(job) {
  let outcome;
  try {
    const recipient = await read(
      db.rpc("gs_alert_recipient", { p_id: job.id }),
    );
    outcome = await notify(job, recipient);
  } catch {
    outcome = job.attempts >= 5 ? "failed" : null;
    console.warn("Lead alert delivery error", {
      channel: job.channel,
      attempt: job.attempts,
    });
  }
  await read(
    db
      .from("gs_lead_alerts")
      .update({
        outcome,
        due_at: new Date(
          Date.now() + 60000 * 2 ** (job.attempts - 1),
        ).toISOString(),
      })
      .eq("id", job.id)
      .eq("attempts", job.attempts),
  );
}

export async function deliverAlerts() {
  const batch = await read(db.rpc("gs_lease_alerts"));
  // Limit parallel sends so marketplace traffic leaves capacity for paid reports.
  for (let i = 0; i < batch.length; i += 2) {
    await Promise.all(batch.slice(i, i + 2).map(deliver));
    if (i + 2 < batch.length)
      await new Promise((resolve) => setTimeout(resolve, 1100));
  }
}
