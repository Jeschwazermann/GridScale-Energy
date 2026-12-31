import { useEffect, useState } from "react";
import { NIGERIA_LGAS, NIGERIA_STATES } from "../constants/nigerianData";
import { formatNaira } from "../utils/formatters";
import { bidApi } from "../services/installerApi";

const action =
  "cursor-pointer rounded-xl bg-teal-800 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:cursor-wait disabled:opacity-50";
const field =
  "mt-1 block min-w-0 w-full rounded-lg border border-slate-300 bg-white px-3 py-2";
const tariff = {
  price: "Total installed price (₦)",
  installation: "Installation included (₦)",
  solarKwp: "Solar array (kWp)",
  inverterKva: "Inverter (kVA)",
  batteryKwh: "Battery (kWh)",
  backupHours: "Backup at average load (h)",
  warrantyMonths: "Workmanship warranty (months)",
  leadDays: "Installation lead time (days)",
};
const descriptions = {
  equipment: "Equipment brands and models",
  exclusions: "Exclusions",
};
const moneyKeys = ["price", "installation"];
const date = (iso) =>
  new Date(iso).toLocaleString("en-GB", {
    timeZone: "Africa/Lagos",
    dateStyle: "medium",
    timeStyle: "short",
  }) + " WAT";
const errorText = (e) =>
  e.response?.data?.error ||
  "Could not confirm the request. Refresh and try again.";

function Options({ row, send }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <caption className="py-3 text-left">
          All totals include installation. Quotes are supplied by installers and
          subject to a site survey.
        </caption>
        <thead>
          <tr className="bg-teal-900 text-white">
            <th className="p-3">Offer</th>
            {row.options.map((o) => (
              <th className="min-w-44 max-w-60 break-words p-3" key={o.id}>
                {o.business || "Installer"}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Object.entries({ ...tariff, ...descriptions }).map(
            ([key, label]) => (
              <tr
                key={key}
                className="border-b border-slate-200 odd:bg-slate-50"
              >
                <th className="min-w-36 p-3 font-medium">{label}</th>
                {row.options.map((o) => (
                  <td
                    key={o.id}
                    className="max-w-60 p-3 align-top whitespace-pre-wrap wrap-anywhere"
                  >
                    {moneyKeys.includes(key)
                      ? formatNaira(o.offer[key])
                      : o.offer[key]}
                  </td>
                ))}
              </tr>
            ),
          )}
          <tr>
            <th className="p-3">Contact</th>
            {row.options.map((o) => (
              <td className="p-3" key={o.id}>
                {row.selected ? (
                  o.id === row.selected ? (
                    <a
                      className="text-teal-800 underline"
                      href={"tel:" + o.phone}
                    >
                      {o.phone}
                    </a>
                  ) : (
                    "—"
                  )
                ) : (
                  <button
                    className={action}
                    onClick={() => {
                      if (
                        window.confirm(
                          "Share your name and email with " +
                            o.business +
                            "? This closes the request and cannot be undone.",
                        )
                      )
                        send("select", {
                          id: row.id,
                          selection: o.id,
                          consent: true,
                        });
                    }}
                  >
                    Choose installer
                  </button>
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function CustomerComparisons({ token, canCreate, api }) {
  const [data, setData] = useState(null);
  const [state, setState] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const path = "/api/billing/comparisons/customer";
  useEffect(() => {
    let active = true;
    api
      .post(path, { token, action: "list" })
      .then((r) => {
        if (active) setData(r.data);
      })
      .catch((e) => {
        if (active) setNotice(errorText(e));
      });
    return () => {
      active = false;
    };
  }, [api, token]);
  async function send(operation, details = {}) {
    setNotice("");
    setBusy(true);
    try {
      const result = await api.post(path, {
        token,
        action: operation,
        ...details,
      });
      if (result.data.url) {
        window.location.assign(result.data.url);
        return;
      }
      setData(result.data);
      if (operation === "create")
        setNotice(
          "Request submitted. We’ll email you when two quotes are ready.",
        );
    } catch (e) {
      setNotice(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset className="my-6 min-w-0 space-y-4" disabled={busy}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Installer comparisons</h2>
        <button
          onClick={() => send("list")}
          className="cursor-pointer text-sm font-semibold text-teal-800 underline"
        >
          Refresh quotes
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {data && canCreate && !data.created && (
        <form
          className="space-y-4 rounded-2xl bg-slate-50 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            send("create", {
              state,
              lga: new FormData(e.currentTarget).get("lga"),
              consent: true,
            });
          }}
        >
          <p>
            Ask up to three verified installers for quotes. Pay ₦1,000 to
            compare once at least two arrive. No report purchase required.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              State
              <select
                required
                className={field}
                value={state}
                onChange={(e) => setState(e.target.value)}
              >
                <option value="">Select state</option>
                {NIGERIA_STATES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              LGA
              <select key={state} name="lga" required className={field}>
                <option value="">Select LGA</option>
                {NIGERIA_LGAS[state]?.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input required type="checkbox" className="mt-1" />
            Share my area, anonymous load details and preliminary sizing with
            eligible local installers. My contact details stay private until I
            choose one.
          </label>
          <button className={action}>Request quotes for free</button>
        </form>
      )}
      {data?.requests.map((row) => {
        const closed = row.closed;
        return (
          <article
            key={row.id}
            className="min-w-0 space-y-3 rounded-2xl border border-slate-200 p-4"
          >
            <h3 className="font-bold">
              {row.lga}, {row.state} · {row.count} of 3 quotes
            </h3>
            {row.cancelled ? (
              <p>Cancelled</p>
            ) : (
              <>
                {!row.selected && (
                  <p className="text-sm">
                    {closed ? "Submissions closed" : "Accepting quotes until"}{" "}
                    {date(row.closes)}
                  </p>
                )}
                {row.paid ? (
                  <Options row={row} send={send} />
                ) : (
                  <>
                    {row.count >= 2 ? (
                      <button
                        className={action}
                        onClick={() => send("checkout", { id: row.id })}
                      >
                        {row.checkout ? "Resume checkout" : "Compare quotes"} ·
                        ₦1,000
                      </button>
                    ) : (
                      <p>
                        {closed
                          ? "Fewer than two quotes arrived. No payment is due."
                          : "Waiting for two quotes. No payment is due."}
                      </p>
                    )}
                    {!row.checkout && !closed && (
                      <button
                        className="ml-3 text-sm underline"
                        onClick={() => {
                          if (window.confirm("Cancel this quote request?"))
                            send("cancel", { id: row.id });
                        }}
                      >
                        Cancel request
                      </button>
                    )}
                  </>
                )}
              </>
            )}
          </article>
        );
      })}
    </fieldset>
  );
}

function OfferForm({ submit }) {
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const offer = Object.fromEntries(new FormData(e.currentTarget));
        for (const key of Object.keys(tariff)) offer[key] = Number(offer[key]);
        if (
          window.confirm(
            "Submit this final quote? Submitted prices cannot be edited.",
          )
        )
          submit({ action: "offer", offer });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries(tariff).map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              className={field}
              name={key}
              type="number"
              required
              min={
                ["price", "solarKwp", "inverterKva"].includes(key) ? 0.01 : 0
              }
              step={["warrantyMonths", "leadDays"].includes(key) ? 1 : 0.01}
            />
          </label>
        ))}
      </div>
      <p>
        Include installation and applicable taxes in the total. Leave out
        contact details and links.
      </p>
      {Object.entries(descriptions).map(([key, label]) => (
        <label className="block" key={key}>
          {label}
          <textarea required className={field} name={key} maxLength={500} />
        </label>
      ))}
      <button className={action}>Submit final quote</button>
    </form>
  );
}

export function InstallerComparisons() {
  const [rows, setRows] = useState([]);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    bidApi
      .list()
      .then((r) => {
        if (active) setRows(r.data);
      })
      .catch((e) => {
        if (active) setNotice(errorText(e));
      });
    return () => {
      active = false;
    };
  }, [revision]);
  async function submit(id, body) {
    setBusy(true);
    try {
      await bidApi.send(id, body);
      setNotice(
        body.action === "claim"
          ? "Slot reserved. Submit your quote before the deadline."
          : "Quote submitted.",
      );
      setRevision((n) => n + 1);
    } catch (e) {
      setNotice(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset
      className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-sm"
      disabled={busy}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="ui-title">Multi-quote requests ({rows.length})</h2>
        <button
          className="text-teal-800 underline"
          onClick={() => {
            setNotice("");
            setRevision((n) => n + 1);
          }}
        >
          Refresh requests
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {rows.map((r) => (
        <details key={r.id} className="border-t border-slate-200 py-3">
          <summary className="cursor-pointer font-semibold">
            {r.lga}, {r.state} · {r.brief.dailyKWh.toFixed(2)} kWh/day ·{" "}
            {r.contact
              ? "Selected"
              : r.offer
                ? "Submitted"
                : r.deadline
                  ? "Reserved"
                  : "Available"}
          </summary>
          <div className="mt-4 space-y-4">
            <p>
              Connected load {r.brief.peakKW.toFixed(2)} kW · Preliminary array{" "}
              {r.brief.pvKWp} kWp · Storage {r.brief.batteryKWh} kWh
            </p>
            {r.contact ? (
              <p>
                Selected by {r.contact.name} ·{" "}
                <a href={"mailto:" + r.contact.email} className="underline">
                  {r.contact.email}
                </a>
              </p>
            ) : r.offer ? (
              <p>Submitted total {formatNaira(r.offer.price)}</p>
            ) : r.deadline ? (
              <>
                <p>
                  Submit by {date(r.deadline)}. Average load{" "}
                  {(r.brief.dailyKWh / 24).toFixed(2)} kW.
                </p>
                <ul>
                  {r.brief.loads.map((l, j) => (
                    <li key={j}>
                      {l.units} × {l.power} W · {l.hours} h/day
                    </li>
                  ))}
                </ul>
                <OfferForm submit={(body) => submit(r.id, body)} />
              </>
            ) : (
              <>
                <p>
                  Up to three companies can quote. Your slot lasts 72 hours or
                  until {date(r.closes)}, whichever is earlier.
                </p>
                <button
                  className={action}
                  onClick={() => submit(r.id, { action: "claim" })}
                >
                  Reserve quote slot
                </button>
              </>
            )}
          </div>
        </details>
      ))}
    </fieldset>
  );
}
