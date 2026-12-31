import { AppError } from "../utils/AppError.js";
export const checks = [
  "identity",
  "phone",
  "credential",
  "registration",
  "portfolio",
  "references",
  "area",
];

export function isReviewer(id) {
  return (
    !!id &&
    (process.env.VERIFICATION_ADMIN_IDS || "")
      .split(",")
      .map((v) => v.trim())
      .includes(id)
  );
}

function field(value, label, max = 160) {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    throw new AppError("Check " + label + ".", 400);
  return value.trim();
}

export function application(body, now = Date.now()) {
  const details = {};
  for (const key of [
    "business",
    "technician",
    "address",
    "credential",
    "state",
    "expires",
    "reference1",
    "reference2",
  ])
    details[key] = field(body[key], key);
  details.lga = body.lga ? field(body.lga, "LGA") : "";
  details.cac = body.registered === true ? field(body.cac, "CAC number") : "";
  const numbers = new Set();
  for (const key of ["phone", "phone1", "phone2"]) {
    const digits = field(body[key], key)
      .replace(/[ ()-]/g, "")
      .replace(/^\+?234/, "0");
    if (!/^0\d{10}$/.test(digits) || numbers.has(digits))
      throw new AppError("Enter three distinct Nigerian phone numbers.", 400);
    numbers.add(digits);
    details[key] = digits;
  }
  const end = Date.parse(details.expires + "T23:00:00Z");
  if (
    !(end > now) ||
    new Date(end).toISOString().slice(0, 10) !== details.expires
  )
    throw new AppError("Enter an unexpired credential date.", 400);
  if (body.consent !== true)
    throw new AppError("Confirm consent to verification.", 400);
  details.consent = true;
  return details;
}

export function review(body) {
  const { decision, confirmed = [] } = body;
  if (
    !["approved", "changes_requested", "rejected", "suspended"].includes(
      decision,
    ) ||
    !Array.isArray(confirmed)
  )
    throw new AppError("Invalid decision.", 400);
  const complete = checks.filter((key) => confirmed.includes(key));
  if (decision === "approved" && complete.length !== checks.length)
    throw new AppError("Complete all screening checks before approval.", 400);
  return {
    p_decision: decision,
    p_notes: field(body.notes, "review notes", 1000),
    p_checks: complete,
  };
}
