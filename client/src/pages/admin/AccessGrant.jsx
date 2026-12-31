import { useState } from "react";
import { adminApi } from "../../services/installerApi";
import { Badge, Button, Input, Select } from "../../components/installer/ui";

export default function AccessGrant({ row, reload }) {
  const [kind, setKind] = useState(
    row.trialEligible ? "trial" : "complimentary",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const days = Number(form.get("days"));
    if (
      !window.confirm(
        "Grant " + days + " days of " + kind + " access to " + row.email + "?",
      )
    )
      return;
    setBusy(true);
    try {
      await adminApi.grant(row.id, { kind, days, reason: form.get("reason") });
      reload();
    } catch (e) {
      setError(
        e.response?.data?.error ||
          "Unable to confirm this grant. Refresh before retrying.",
      );
      setBusy(false);
    }
  }
  return (
    <article className="space-y-2 border-t border-slate-200 py-4 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{row.email}</strong>
        <Badge tone={row.plan === "inactive" ? "warning" : "success"}>
          {row.plan}
        </Badge>
      </div>
      {row.expires && (
        <p className="ui-caption">
          Access through{" "}
          {new Date(row.expires).toLocaleString("en-GB", {
            timeZone: "Africa/Lagos",
          })}{" "}
          WAT
        </p>
      )}
      {row.grantable && (
        <details>
          <summary className="cursor-pointer font-semibold text-teal-800 hover:underline">
            Grant access
          </summary>
          <form onSubmit={submit}>
            <fieldset
              disabled={busy}
              className="mt-3 grid gap-4 sm:grid-cols-2"
            >
              <Select
                label="Access type"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                {row.trialEligible && (
                  <option value="trial">Extend trial</option>
                )}
                <option value="complimentary">Complimentary Solo tools</option>
              </Select>
              <Input
                label="Days to add"
                type="number"
                required
                name="days"
                min="1"
                max={kind === "trial" ? 30 : 365}
              />
              <Input
                label="Internal reason"
                name="reason"
                minLength={3}
                maxLength={500}
                required
              />
              <Button type="submit" className="self-end">
                Confirm grant
              </Button>
            </fieldset>
            {error && <p role="alert">{error}</p>}
          </form>
        </details>
      )}
    </article>
  );
}
