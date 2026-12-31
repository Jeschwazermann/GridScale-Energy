import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { verificationApi } from "../../services/installerApi";
import {
  Button,
  Card,
  Input,
  PageHeader,
  Select,
} from "../../components/installer/ui";
import { NIGERIA_STATES, NIGERIA_LGAS } from "../../constants/nigerianData";

const fields = {
  business: "Business or trading name",
  technician: "Responsible technical lead",
  phone: "Business phone",
  address: "Operating address",
  credential: "NEMSA credential number",
  expires: "Credential expiry",
  reference1: "First customer reference",
  phone1: "First reference phone",
  reference2: "Second customer reference",
  phone2: "Second reference phone",
};
const checks = {
  identity: "Identity matches the responsible technical lead",
  phone: "Business phone confirmed by call",
  credential: "Relevant NEMSA credential and expiry verified",
  registration:
    "CAC record verified or applicant is an unregistered individual",
  portfolio: "Previous installations reviewed",
  references: "Both customer references independently confirmed",
  area: "Operating address and service area confirmed",
};
const message = (err) =>
  err.response?.data?.error || "Unable to complete this request. Please retry.";

function Application({ previous, refresh }) {
  const [region, setRegion] = useState(previous.state || "");
  const [registered, setRegistered] = useState(!!previous.cac);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("file");
    if (file.size > 3145728 || file.type !== "application/pdf")
      return setError("Choose one PDF up to 3 MB.");
    setBusy(true);
    setError("");
    try {
      const encoded = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await verificationApi.submit({
        ...Object.fromEntries(form),
        registered,
        consent: form.has("consent"),
        file: encoded,
      });
      refresh();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="space-y-5">
          <h2 className="ui-title">Apply for manual verification</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {Object.entries(fields).map(([key, label]) => (
              <Input
                key={key}
                name={key}
                required
                maxLength={160}
                defaultValue={previous[key]}
                type={
                  key === "expires"
                    ? "date"
                    : key.startsWith("phone")
                      ? "tel"
                      : "text"
                }
                label={label}
              />
            ))}
            <Select
              name="state"
              label="Service state"
              required
              value={region}
              onChange={(e) => setRegion(e.target.value)}
            >
              <option value="">Choose a state</option>
              {NIGERIA_STATES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
            <Select
              key={region}
              name="lga"
              label="Service area"
              defaultValue={region === previous.state ? previous.lga : ""}
            >
              <option value="">All LGAs in this state</option>
              {NIGERIA_LGAS[region]?.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </div>
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={registered}
              onChange={(e) => setRegistered(e.target.checked)}
            />{" "}
            Registered with CAC
          </label>
          {registered && (
            <Input
              name="cac"
              label="CAC registration number"
              required
              defaultValue={previous.cac}
            />
          )}
          <Input
            type="file"
            required
            name="file"
            accept="application/pdf"
            label="Private evidence PDF · 3 MB maximum"
            hint="Include your credential, business registration if applicable and photos of past installations. Redact customer details and ID numbers. A reviewer will contact you to confirm identity."
          />
          <label className="flex items-start gap-2 text-sm">
            <input required type="checkbox" name="consent" className="mt-1" />I
            have permission to share these references and photos. I agree to
            verification calls and will contact only customers who request an
            introduction.
          </label>
          {error && <p role="alert">{error}</p>}
          <Button type="submit">
            {busy ? "Submitting…" : "Submit application"}
          </Button>
        </fieldset>
      </form>
    </Card>
  );
}

function Review({ row, refresh }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function decide(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const decision = form.get("decision");
    if (
      !window.confirm(
        "Record this decision and share your feedback with the installer?",
      )
    )
      return;
    setBusy(true);
    try {
      await verificationApi.review(row.id, {
        decision,
        notes: form.get("notes"),
        confirmed: form.getAll("confirmed"),
      });
      refresh();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  const d = row.details;
  return (
    <details className="border-t border-slate-200 py-3">
      <summary className="cursor-pointer font-semibold">
        {d.business} · {d.state} ·{" "}
        {new Date(row.submitted_at).toLocaleDateString("en-GB")}
      </summary>
      <form onSubmit={decide}>
        <fieldset className="mt-4 space-y-4" disabled={busy}>
          <dl className="grid gap-3 sm:grid-cols-2">
            {Object.entries({ ...fields, cac: "CAC", lga: "LGA" }).map(
              ([key, label]) => (
                <div key={key}>
                  <dt className="ui-caption">{label}</dt>
                  <dd className="break-words">
                    {d[key] || (key === "lga" ? "Statewide" : "Unregistered")}
                  </dd>
                </div>
              ),
            )}
          </dl>
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                window.location.assign(
                  (await verificationApi.evidence(row.id)).data.signedUrl,
                );
              } catch (err) {
                setError(message(err));
              }
            }}
          >
            Download evidence
          </Button>
          {row.decision === "submitted" &&
            Object.entries(checks).map(([key, label]) => (
              <label key={key} className="flex gap-2">
                <input type="checkbox" name="confirmed" value={key} />
                {label}
              </label>
            ))}
          <Select name="decision" label="Decision" required>
            <option value="">Choose a decision</option>
            {row.decision === "approved" ? (
              <option value="suspended">Suspend access</option>
            ) : (
              <>
                <option value="approved">Approve</option>
                <option value="changes_requested">Request changes</option>
                <option value="rejected">Reject</option>
              </>
            )}
          </Select>
          <Input
            label="Feedback to installer"
            required
            name="notes"
            maxLength={1000}
          />
          {error && <p role="alert">{error}</p>}
          <Button type="submit">Record decision</Button>
        </fieldset>
      </form>
    </details>
  );
}

export function Queue({ workspace, onDecision }) {
  const [status, setStatus] = useState(workspace ? "approved" : "submitted");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    verificationApi
      .queue(status, page, workspace)
      .then((r) => {
        if (active) setRows(r.data);
      })
      .catch(() => {
        if (active) setRows(false);
      });
    return () => {
      active = false;
    };
  }, [status, revision, page, workspace]);
  function refresh() {
    setRows(null);
    setRevision((n) => n + 1);
  }
  return (
    <Card className="space-y-4">
      <h2 className="ui-title">Reviewer workspace</h2>
      {!workspace && (
        <Select
          label="Review queue"
          value={status}
          onChange={(e) => {
            setPage(0);
            setStatus(e.target.value);
            refresh();
          }}
        >
          <option value="submitted">Awaiting review</option>
          <option value="approved">Approved installers</option>
        </Select>
      )}
      {rows === null ? (
        <p>Loading…</p>
      ) : rows === false ? (
        <p>Unable to load applications.</p>
      ) : rows.length ? (
        rows.map((row) => (
          <Review
            key={row.id}
            row={row}
            refresh={() => {
              refresh();
              onDecision?.();
            }}
          />
        ))
      ) : (
        <p>No applications in this queue.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {page > 0 && (
          <Button
            variant="secondary"
            onClick={() => {
              setPage(page - 1);
              refresh();
            }}
          >
            Previous
          </Button>
        )}
        <Button variant="secondary" onClick={refresh}>
          Refresh queue
        </Button>
        {rows?.length === 25 && (
          <Button
            variant="secondary"
            onClick={() => {
              setPage(page + 1);
              refresh();
            }}
          >
            Next
          </Button>
        )}
      </div>
    </Card>
  );
}

export default function VerificationPage() {
  const [data, setData] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    verificationApi
      .status()
      .then((r) => {
        if (active) setData(r.data);
      })
      .catch(() => {
        if (active) setData(false);
      });
    return () => {
      active = false;
    };
  }, [revision]);
  const refresh = () => setRevision((n) => n + 1);
  if (!data)
    return data === null ? (
      <p>Loading verification…</p>
    ) : (
      <Button onClick={refresh}>Retry verification status</Button>
    );
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        title="Installer verification"
        description="A current approval and paid subscription are both required for local customer introductions."
      />
      <Card className="space-y-3">
        <h2 className="ui-title capitalize">
          {data.verification.replaceAll("_", " ")}
        </h2>
        {data.latest?.feedback && (
          <p className="break-words">{data.latest.feedback}</p>
        )}
        {data.until && (
          <p>
            Approval expiry · {new Date(data.until).toLocaleDateString("en-GB")}
          </p>
        )}
        {data.canClaim ? (
          <Link className="text-teal-800 underline" to="/installer/leads">
            View local enquiries
          </Link>
        ) : (
          <Link className="text-teal-800 underline" to="/installer/settings">
            Check subscription
          </Link>
        )}
      </Card>
      {data.admin && (
        <Button as={Link} to="/admin">
          Platform administration
        </Button>
      )}
      {data.reviewer && <Queue />}
      {["draft", "changes_requested", "rejected", "expired"].includes(
        data.verification,
      ) && (
        <Application previous={data.latest?.details || {}} refresh={refresh} />
      )}
    </div>
  );
}
