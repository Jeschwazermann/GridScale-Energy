import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import axios from "axios";

const currency = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
});
const money = (value) => currency.format(value);
const request = (payload) =>
  axios.post("/api/proposals/view", payload, {
    baseURL: import.meta.env.VITE_API_URL,
  });
const labels = {
  accepted: "Option accepted",
  declined: "Proposal declined",
  revision: "Changes requested",
};

function Proposal({ token }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [response, setResponse] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    request({ token })
      .then((res) => {
        if (active) setData(res.data);
      })
      .catch(() => {
        if (active)
          setError(
            "Unable to open this proposal. Check your connection or ask for a fresh link.",
          );
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function respond(decision, selected) {
    const question =
      decision === "accepted"
        ? "Accept " +
          data.options[selected].name +
          " for " +
          money(data.options[selected].total) +
          "?"
        : decision === "revision"
          ? "Send this request for changes?"
          : "Decline the entire proposal?";
    if (
      !window.confirm(
        question + " Your response will be final for this version.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      setData((await request({ token, decision, selected, response })).data);
    } catch {
      setError(
        "Could not confirm your response. Refresh to check whether this version is still open.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return (
      <p className="p-8" role="status">
        {error || "Opening your proposal…"}
      </p>
    );
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900">
      <article className="mx-auto max-w-5xl space-y-6">
        <header className="rounded-2xl bg-teal-900 p-7 text-white">
          <p className="text-teal-100">
            GridScale Africa · Solar proposal v{data.revision}
          </p>
          <h1 className="my-3 text-3xl font-semibold">
            {data.company || "Solar installation proposal"}
          </h1>
          <p>Link expires {new Date(data.expires).toLocaleString("en-GB")}</p>
        </header>
        <div className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(270px,1fr))]">
          {data.options.map((option, i) => (
            <section
              key={i}
              className="min-w-0 rounded-xl border border-slate-200 bg-white p-5"
            >
              <h2 className="break-words text-xl font-semibold">
                {option.name}
              </h2>
              <p className="my-3 break-words text-2xl font-bold text-teal-800">
                {money(option.total)}
              </p>
              {option.items.map((item, j) => (
                <div className="border-t border-slate-100 py-3" key={j}>
                  <p className="break-words">{item.description}</p>
                  <p className="text-sm text-slate-600">
                    {item.quantity} × {money(item.unitPrice)}
                  </p>
                </div>
              ))}
              <p className="text-sm">
                Subtotal {money(option.subtotal)} · VAT {money(option.vat)}
              </p>
              {data.selected === i && (
                <strong className="text-teal-800">Accepted</strong>
              )}
            </section>
          ))}
        </div>
        <div className="space-y-2 whitespace-pre-wrap break-words">
          {data.validity && <p>Valid through {data.validity}</p>}
          {data.terms && (
            <p>
              <strong>Payment terms</strong> · {data.terms}
            </p>
          )}
          {data.notes && <p>{data.notes}</p>}
        </div>
        {data.decision ? (
          <p role="status" className="rounded-xl bg-teal-100 p-4">
            {labels[data.decision]}. Your response has been recorded.
          </p>
        ) : (
          <fieldset disabled={busy} className="space-y-4">
            <p>
              Choose one complete option. Arrange payment directly with your
              installer.
            </p>
            <textarea
              aria-label="Message to installer"
              placeholder="Message to installer (required for changes)"
              maxLength={1000}
              className="w-full rounded-xl border p-3"
              value={response}
              onChange={(e) => setResponse(e.target.value)}
            />
            <div className="flex flex-wrap gap-3">
              {data.options.map((o, i) => (
                <button
                  key={i}
                  className="rounded-xl bg-teal-800 px-4 py-3 text-white"
                  onClick={() => respond("accepted", i)}
                >
                  Accept {o.name}
                </button>
              ))}
              <button
                disabled={!response.trim()}
                className="rounded-xl border px-4 py-3 disabled:opacity-50"
                onClick={() => respond("revision")}
              >
                Request changes
              </button>
              <button
                className="px-3 text-red-800"
                onClick={() => respond("declined")}
              >
                Decline
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
          </fieldset>
        )}
      </article>
    </main>
  );
}

export default function ProposalPage() {
  const { hash } = useLocation();
  return <Proposal key={hash} token={hash.slice(1)} />;
}
