import { useState } from "react";

const kinds = {
  lead: "Installer introduction",
  comparison: "Quote comparison",
  report: "Energy report",
};
const button =
  "cursor-pointer rounded-xl bg-teal-800 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50";
const field =
  "mt-1 block w-full rounded-xl border border-slate-300 bg-white p-3";

export default function ComplaintForm({ api, token }) {
  const [subjects, setSubjects] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  async function send(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = subjects ? Object.fromEntries(new FormData(form)) : {};
    setBusy(true);
    setNotice("");
    try {
      const { data } = await api.post("/api/billing/support", {
        token,
        ...body,
      });
      if (!subjects) setSubjects(data);
      else {
        setNotice("Complaint received. The GridScale team will review it.");
        form.reset();
      }
    } catch (err) {
      setNotice(
        err.response?.data?.error || "Unable to continue. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mt-8 space-y-3 border-t border-slate-200 pt-5">
      <h2 className="text-xl font-bold">Need help?</h2>
      {!subjects ? (
        <button type="button" className={button} disabled={busy} onClick={send}>
          Report a problem
        </button>
      ) : !subjects.length ? (
        <p>No purchases or introductions found for this email.</p>
      ) : (
        <form onSubmit={send}>
          <fieldset disabled={busy} className="min-w-0 space-y-4">
            <label className="block">
              Which request is this about?
              <select className={field} name="subject" required>
                <option value="">Choose a request</option>
                {subjects.map((row) => (
                  <option key={row.subject} value={row.subject}>
                    {kinds[row.subject.split("/")[0]]} ·{" "}
                    {new Date(row.occurred_at).toLocaleString("en-GB", {
                      timeZone: "Africa/Lagos",
                    })}{" "}
                    WAT
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              What happened?
              <textarea
                className={field}
                name="message"
                rows={4}
                minLength={10}
                maxLength={2000}
                required
              />
            </label>
            <p className="text-sm">
              Leave out passwords, bank details and card numbers. Only the
              GridScale support team can read this message.
            </p>
            <button className={button}>Submit complaint</button>
          </fieldset>
        </form>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
