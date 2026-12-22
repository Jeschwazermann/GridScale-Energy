import app from "./app.js";
import dotenv from "dotenv";

dotenv.config();
const PORT = process.env.PORT;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

if (process.env.BILLING_ENABLED === "true") {
  const {deliverNext} = await import("./services/fulfilment.js");
  async function work() {
    try { await deliverNext(); }
    catch (error) {
      console.error("Energy report delivery failed", {
        stage: error.stage ?? "queue",
        type: error.cause?.name ?? error.name ?? "Unknown",
      });
    }
    finally { setTimeout(work,15000).unref(); }
  }
  work();
}
