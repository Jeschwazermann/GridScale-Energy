import app from "./app.js";
import dotenv from "dotenv";

dotenv.config();
const PORT = process.env.PORT;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

if (process.env.BILLING_ENABLED === "true") {
  const { deliverNext } = await import("./services/fulfilment.js");
  async function work() {
    try {
      await deliverNext();
    } catch (error) {
      console.error("Energy report delivery failed", {
        stage: error.stage ?? "queue",
        type: error.cause?.name ?? error.name ?? "Unknown",
      });
    } finally {
      setTimeout(work, 15000).unref();
    }
  }
  work();
}

if (process.env.LEAD_ALERTS_ENABLED === "true") {
  const { deliverAlerts } = await import("./services/leadAlerts.js");
  async function processLeadQueue() {
    try {
      await deliverAlerts();
    } catch {
      console.error(
        "Lead alert queue unavailable. Check marketplace migrations.",
      );
    } finally {
      setTimeout(processLeadQueue, 15000).unref();
    }
  }
  processLeadQueue();
}

if (
  process.env.COMPARISONS_ENABLED === "true" &&
  process.env.BILLING_ENABLED === "true"
) {
  const { notifyComparison } = await import("./services/fulfilment.js");
  async function checkComparisons() {
    try {
      await notifyComparison();
    } catch {
      console.error("Comparison notification unavailable. Retrying.");
    } finally {
      setTimeout(checkComparisons, 15000).unref();
    }
  }
  checkComparisons();
}

if (
  process.env.TRIAL_REMINDERS_ENABLED === "true" &&
  process.env.BILLING_ENABLED === "true" &&
  process.env.CLIENT_URL &&
  process.env.REPORT_FROM &&
  process.env.RESEND_API_KEY
) {
  const { remindTrial } = await import("./services/fulfilment.js");
  async function reminders() {
    try {
      await remindTrial();
    } catch {
      console.error("Trial reminder unavailable. Retrying.");
    } finally {
      setTimeout(reminders, 30000).unref();
    }
  }
  reminders();
}
