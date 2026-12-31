export function workspaceStatus(row, now = Date.now()) {
  const paid =
    ["solo", "team"].includes(row.plan) && Date.parse(row.paid_until) > now;
  const end = Math.max(
    Date.parse(row.trial_started_at) + 14 * 86400000 || 0,
    Date.parse(row.trial_extended_until) || 0,
  );
  const complimentary = !paid && Date.parse(row.complimentary_until) > now;
  const trial = end > now && !row.plan;
  return {
    plan: paid
      ? row.plan
      : complimentary
        ? "complimentary"
        : trial
          ? "trial"
          : "inactive",
    expires: paid
      ? row.paid_until
      : complimentary
        ? row.complimentary_until
        : trial
          ? new Date(end).toISOString()
          : null,
    seats: paid && row.plan === "team" ? 3 : 1,
    verification:
      row.verification === "approved" && !(Date.parse(row.verified_until) > now)
        ? "expired"
        : row.verification,
    canClaim:
      paid &&
      row.verification === "approved" &&
      Date.parse(row.verified_until) > now,
  };
}

export function leadPreview(row) {
  if (row.claimed_by) return row;
  const { id, state, lga, status, created_at } = row;
  return {
    id,
    state,
    lga,
    status,
    created_at,
    name: "Solar enquiry",
    claimed_by: null,
  };
}
