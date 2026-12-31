import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "../utils/AppError.js";

export const prices = Object.freeze({
  comparison: 100000,
  report: 150000,
  solo: 300000,
  team: 1000000,
});
export function signatureValid(
  raw,
  headers,
  env = process.env,
  now = Date.now(),
) {
  const signed = headers["paystack-signature"];
  const secret = env.PAYSTACK_WEBHOOK_SECRET;
  const matches = (key, prefix, hex) =>
    typeof hex === "string" &&
    /^[a-f0-9]{128}$/.test(hex) &&
    timingSafeEqual(
      createHmac("sha512", key).update(prefix).update(raw).digest(),
      Buffer.from(hex, "hex"),
    );
  if (!secret)
    return (
      !!env.PAYSTACK_SECRET_KEY &&
      matches(env.PAYSTACK_SECRET_KEY, "", headers["x-paystack-signature"])
    );
  if (!signed) return false;
  const fields = signed.split(",").map((s) => s.trim());
  const t = fields.find((s) => s.startsWith("t="))?.slice(2);
  return (
    /^\d+$/.test(t) &&
    Math.abs(now / 1000 - Number(t)) <= 300 &&
    fields.some(
      (s) =>
        s.startsWith("v1=") &&
        s.includes(":") &&
        matches(secret, t + ".", s.split(":")[1]),
    )
  );
}

export async function paystack(path, body) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (
    !key ||
    (!key.startsWith("sk_test_") && process.env.ALLOW_LIVE_PAYMENTS !== "true")
  )
    throw new AppError("Payment service unavailable.", 503);
  const result = await fetch("https://api.paystack.co/" + path, {
    method: body ? "POST" : "GET",
    signal: AbortSignal.timeout(12000),
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!result.ok)
    throw new AppError("Payment provider unavailable. Please retry.", 502);
  const json = await result.json();
  if (!json.status || !json.data)
    throw new AppError("Unable to confirm payment.", 502);
  return json.data;
}

export const planCode = (tx) =>
  tx.plan_object?.plan_code || tx.plan?.plan_code || tx.plan;
export function verifyCharge(order, tx, reference) {
  if (
    !order ||
    tx.status !== "success" ||
    tx.currency !== "NGN" ||
    tx.reference !== reference ||
    !Number.isFinite(Date.parse(tx.paid_at)) ||
    tx.amount !== order.amount ||
    tx.customer?.email?.toLowerCase() !== order.email ||
    !tx.customer.customer_code ||
    (["report", "comparison"].includes(order.product)
      ? reference !== order.reference || planCode(tx)
      : !order.plan_code ||
        planCode(tx) !== order.plan_code ||
        (reference !== order.reference &&
          tx.customer.customer_code !== order.customer_code))
  )
    throw new AppError("Payment details did not match this order.", 409);
}
